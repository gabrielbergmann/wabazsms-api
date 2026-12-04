import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { Nivel } from '../../dominio/codigo-provedor';
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { ESTRATEGIAS_POR_NIVEL, type EscolhaRoteamento } from '../../dominio/estrategias';
import type { Provedor } from '../../dominio/provedor.entidade';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import { Tentativa } from '../../dominio/tentativa.entidade';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import type { OfertaEmCache } from '../portas/cache-ofertas.porta';
import type { NumeroComprado, ProvedorNumerosPorta } from '../portas/provedor-numeros.porta';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { LeitorCandidatos } from '../roteamento/leitor-candidatos';
import { RegistrarFalhaProvedorCasoDeUso } from './registrar-falha-provedor.caso-de-uso';
import { RegistrarSucessoProvedorCasoDeUso } from './registrar-sucesso-provedor.caso-de-uso';

export interface SolicitarNumeroEntrada {
  pedidoId: string;
  organizacaoId: string;
  nivel: Nivel;
  /** Número da tentativa do pedido (compras recusadas repetem a mesma ordem, ADR-003). */
  ordemTentativa: number;
  precoVendaCentavos: bigint;
  /** Nenhuma compra começa depois deste instante (RNF02; padrão do pedido: criação + 10 s). */
  prazoOrcamentoEm: Date;
}

export interface NumeroSolicitado {
  tentativaId: string;
  numeroTelefone: string;
  operadora: string | null;
  cancelavelApos: Date;
  prazoMaximoProvedorEm: Date;
  suportaNovoSms: boolean;
  ordem: number;
}

/**
 * Obtém um número para o pedido (HU01; fluxo 1 da spec 005). Chamado pela 006 fora de
 * transação: escolhe pela estratégia do nível usando só o cache, tenta os candidatos em ordem
 * dentro do orçamento de tempo e devolve número e prazos sem o nome do fornecedor.
 */
@Injectable()
export class SolicitarNumeroCasoDeUso {
  constructor(
    private readonly leitor: LeitorCandidatos,
    private readonly registrarFalha: RegistrarFalhaProvedorCasoDeUso,
    private readonly registrarSucesso: RegistrarSucessoProvedorCasoDeUso,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(entrada: SolicitarNumeroEntrada): Promise<NumeroSolicitado> {
    const { candidatos, provedores, ofertas } = await this.leitor.ler(entrada.pedidoId);
    const escolhas = ESTRATEGIAS_POR_NIVEL[entrada.nivel].ordenar(
      candidatos,
      entrada.precoVendaCentavos,
    );
    const recusas: string[] = [];

    for (const escolha of escolhas) {
      if (this.relogio.agora() >= entrada.prazoOrcamentoEm) break;
      const provedor = provedores.get(escolha.codigo);
      const oferta = ofertas.get(escolha.codigo);
      if (provedor === undefined || oferta === undefined) continue;

      const resultado = await this.tentar(entrada, escolha, provedor, oferta);
      if (resultado !== null) return resultado;
      recusas.push(escolha.codigo);
    }
    throw ProvedoresErros.semNumeroDisponivel({
      nivel: entrada.nivel,
      candidatos: escolhas.length,
      recusas,
    });
  }

  private async tentar(
    entrada: SolicitarNumeroEntrada,
    escolha: EscolhaRoteamento,
    provedor: Provedor,
    oferta: OfertaEmCache,
  ): Promise<NumeroSolicitado | null> {
    const adaptador = this.registro.adaptadorPara(provedor);
    const cotacao = cotacaoDaOferta(oferta);
    const tentativa = Tentativa.iniciarCompra({
      id: this.geradorId.gerar(),
      pedidoId: entrada.pedidoId,
      organizacaoId: entrada.organizacaoId,
      provedorId: provedor.id,
      ordem: entrada.ordemTentativa,
      premium: escolha.premium,
      agora: this.relogio.agora(),
    });
    await this.transacao.emTransacao(() => this.tentativas.inserir(tentativa));

    let comprado: NumeroComprado;
    try {
      comprado = await adaptador.comprarNumero({
        idTentativa: tentativa.id,
        premium: escolha.premium,
        custoMaximo: custoMaximo(entrada.precoVendaCentavos, oferta, cotacao),
      });
    } catch (erro) {
      if (!(erro instanceof ErroProvedor)) throw erro;
      const agora = this.relogio.agora();
      if (erro.tempoEsgotado) tentativa.marcarIncerta(agora, erro.categoria);
      else tentativa.registrarFalhaCompra(erro.categoria, agora);
      await this.transacao.emTransacao(() => this.tentativas.salvar(tentativa));
      await this.registrarFalha.executar({ provedorId: provedor.id, categoria: erro.categoria });
      return null;
    }

    return this.registrarNumero(tentativa, comprado, adaptador, provedor, oferta, escolha, cotacao);
  }

  private async registrarNumero(
    tentativa: Tentativa,
    comprado: NumeroComprado,
    adaptador: ProvedorNumerosPorta,
    provedor: Provedor,
    oferta: OfertaEmCache,
    escolha: EscolhaRoteamento,
    cotacao: CotacaoDolar | null,
  ): Promise<NumeroSolicitado> {
    const capacidades = adaptador.capacidades();
    const custo =
      comprado.custo ??
      Dinheiro.deCentavos(
        escolha.premium && oferta.custoPremiumCentavos !== null
          ? oferta.custoPremiumCentavos
          : oferta.custoCentavos,
        oferta.moeda,
      );
    const custoBrl = cotacao === null ? custo : cotacao.converterParaReais(custo);
    const agora = this.relogio.agora();
    tentativa.registrarNumero(
      {
        referenciaExterna: comprado.referenciaExterna,
        numeroTelefone: comprado.numeroTelefone,
        operadora: comprado.operadora,
        custo,
        custoBrl,
        cotacaoMicro: custo.moeda === 'USD' ? (cotacao?.micro ?? null) : null,
        cancelamentoMinimoSegundos: capacidades.cancelamentoMinimoSegundos,
        janelaMaximaSegundos: capacidades.janelaMaximaSegundos,
      },
      agora,
    );
    await this.transacao.emTransacao(async () => {
      await this.tentativas.salvar(tentativa);
      this.transacao.aposConfirmar(() =>
        this.agendador.agendarConsulta(
          tentativa.id,
          capacidades.intervaloConsultaSegundos * 1000,
          1,
        ),
      );
    });
    await this.registrarSucesso.executar(provedor);

    const dados = tentativa.dados;
    return {
      tentativaId: tentativa.id,
      numeroTelefone: comprado.numeroTelefone,
      operadora: comprado.operadora,
      cancelavelApos: dados.cancelavelApos ?? agora,
      prazoMaximoProvedorEm: dados.prazoMaximoProvedorEm ?? agora,
      suportaNovoSms: capacidades.suportaNovoSms,
      ordem: dados.ordem,
    };
  }
}

/** Cotação gravada junto da oferta (custos em dólar); `null` para fornecedor em real. */
function cotacaoDaOferta(oferta: OfertaEmCache): CotacaoDolar | null {
  return oferta.cotacaoMicro === null
    ? null
    : CotacaoDolar.deMicro(oferta.cotacaoMicro, oferta.atualizadaEm, 'REGISTRADA');
}

/** Preço de venda convertido para a moeda do fornecedor (ADR-004: `maxPrice` no SVN). */
function custoMaximo(
  precoVendaCentavos: bigint,
  oferta: OfertaEmCache,
  cotacao: CotacaoDolar | null,
): Dinheiro | null {
  const preco = Dinheiro.deCentavos(precoVendaCentavos);
  if (oferta.moeda === 'BRL') return preco;
  return cotacao === null ? null : cotacao.converterReaisParaDolar(preco);
}
