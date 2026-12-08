import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { AtivarProvedorCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/ativar-provedor.caso-de-uso';
import { ConfigurarProvedorCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/configurar-provedor.caso-de-uso';
import { ConsultarCotacaoVigenteCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/consultar-cotacao-vigente.caso-de-uso';
import { DefinirPrioridadeProvedorCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/definir-prioridade-provedor.caso-de-uso';
import { DesativarProvedorCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/desativar-provedor.caso-de-uso';
import {
  ListarProvedoresCasoDeUso,
  type ProvedorResumo,
} from '../../../provedores/aplicacao/casos-de-uso/listar-provedores.caso-de-uso';
import {
  ListarTentativasCasoDeUso,
  type TentativaPainel,
} from '../../../provedores/aplicacao/casos-de-uso/listar-tentativas.caso-de-uso';
import { RegistrarCotacaoDolarCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/registrar-cotacao-dolar.caso-de-uso';
import { ResumirProvedoresPeriodoCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/resumir-provedores-periodo.caso-de-uso';
import { ResumirTentativasPorPedidosCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/resumir-tentativas-por-pedidos.caso-de-uso';
import { SolicitarAtualizacaoSaldoCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/solicitar-atualizacao-saldo.caso-de-uso';
import type { AtorPlataforma } from '../../aplicacao/ator-plataforma';
import type {
  CotacaoPlataforma,
  IndicadoresProvedorPlataforma,
  ProvedoresPlataformaPorta,
  ProvedorPlataforma,
  ResumoTentativasPedido,
  TentativaPlataforma,
} from '../../aplicacao/portas/provedores-plataforma.porta';
import type { CotacaoInformada } from '../../dominio/cotacao';
import type { Periodo } from '../../dominio/periodo';
import { data } from './erros-donos';

/** Tentativas de um pedido numa página (o máximo da listagem da 005). */
const TENTATIVAS_POR_PEDIDO = 100;

export function provedorPlataforma(resumo: ProvedorResumo): ProvedorPlataforma {
  return {
    id: resumo.id,
    codigo: resumo.codigo,
    nome: resumo.nome,
    configurado: resumo.configurado,
    ativo: resumo.ativo,
    prioridade: resumo.prioridade,
    credenciaisConfiguradas: resumo.credencialConfigurada,
    saldo:
      resumo.saldo === null
        ? null
        : {
            valorCentavos: resumo.saldo.valorCentavos,
            moeda: resumo.saldo.moeda,
            valorBrlCentavos: resumo.saldo.valorBrlCentavos,
            lidoEm: data(resumo.saldo.lidoEm),
          },
    foraDoRoteamentoAte: data(resumo.retiradoAte),
    motivoRetirada: resumo.motivoRetirada,
    taxaEntrega: { ...resumo.taxaEntrega },
  };
}

export function tentativaPlataforma(tentativa: TentativaPainel): TentativaPlataforma {
  return {
    id: tentativa.id,
    ordem: tentativa.ordem,
    provedor: tentativa.provedor,
    status: tentativa.status,
    motivoEncerramento: tentativa.motivoEncerramento,
    motivoFalha: tentativa.motivoFalha,
    numeroTelefone: tentativa.numeroTelefone,
    operadora: tentativa.operadora,
    custoCentavos: tentativa.custoCentavos,
    custoMoeda: tentativa.custoMoeda,
    cotacao: tentativa.cotacao,
    custoBrlCentavos: tentativa.custoBrlCentavos,
    custoAdicionalBrlCentavos: tentativa.custoAdicionalBrlCentavos,
    codigoRecebido: tentativa.codigoRecebido,
    codigoRecebidoEm: data(tentativa.codigoRecebidoEm),
    criadoEm: data(tentativa.criadoEm),
    finalizadaEm: data(tentativa.finalizadaEm),
  };
}

/** Provedores, tentativas e cotação pelos casos de uso exportados da 005. */
@Injectable()
export class ProvedoresPlataformaAdaptador implements ProvedoresPlataformaPorta {
  constructor(
    private readonly listarProvedores: ListarProvedoresCasoDeUso,
    private readonly ativarProvedor: AtivarProvedorCasoDeUso,
    private readonly desativarProvedor: DesativarProvedorCasoDeUso,
    private readonly definirPrioridadeProvedor: DefinirPrioridadeProvedorCasoDeUso,
    private readonly configurarProvedor: ConfigurarProvedorCasoDeUso,
    private readonly solicitarAtualizacaoSaldo: SolicitarAtualizacaoSaldoCasoDeUso,
    private readonly resumirProvedores: ResumirProvedoresPeriodoCasoDeUso,
    private readonly listarTentativas: ListarTentativasCasoDeUso,
    private readonly resumirTentativas: ResumirTentativasPorPedidosCasoDeUso,
    private readonly consultarCotacao: ConsultarCotacaoVigenteCasoDeUso,
    private readonly registrarCotacaoDolar: RegistrarCotacaoDolarCasoDeUso,
  ) {}

  async listar(): Promise<ProvedorPlataforma[]> {
    return (await this.listarProvedores.executar()).map(provedorPlataforma);
  }

  ativar(codigo: string, ator: AtorPlataforma): Promise<void> {
    return this.ativarProvedor.executar({ codigo, ator });
  }

  desativar(codigo: string, ator: AtorPlataforma): Promise<void> {
    return this.desativarProvedor.executar({ codigo, ator });
  }

  definirPrioridade(codigo: string, prioridade: number, ator: AtorPlataforma): Promise<void> {
    return this.definirPrioridadeProvedor.executar({ codigo, prioridade, ator });
  }

  async gravarCredenciais(
    codigo: string,
    credenciais: { credencial: string; segredoWebhook?: string },
    ator: AtorPlataforma,
  ): Promise<{ atualizadoEm: Date }> {
    const gravado = await this.configurarProvedor.executar({ codigo, ...credenciais, ator });
    return { atualizadoEm: gravado.atualizadoEm };
  }

  async solicitarSaldo(codigo: string): Promise<{ solicitadoEm: Date }> {
    const solicitado = await this.solicitarAtualizacaoSaldo.executar({ codigo });
    return { solicitadoEm: solicitado.solicitadoEm };
  }

  resumirPeriodo(periodo: Periodo): Promise<IndicadoresProvedorPlataforma[]> {
    return this.resumirProvedores.executar(periodo);
  }

  async tentativasDoPedido(pedidoId: string): Promise<TentativaPlataforma[]> {
    const pagina = await this.listarTentativas.executar({
      pedidoId,
      pagina: 1,
      tamanho: TENTATIVAS_POR_PEDIDO,
    });
    return pagina.itens.map(tentativaPlataforma).sort((a, b) => a.ordem - b.ordem);
  }

  async resumirPorPedidos(
    pedidoIds: readonly string[],
  ): Promise<Map<string, ResumoTentativasPedido>> {
    const resumos = await this.resumirTentativas.executar({ pedidoIds });
    return new Map(
      [...resumos].map(([pedidoId, resumo]) => [
        pedidoId,
        {
          tentativas: resumo.tentativas,
          custo: Dinheiro.deCentavos(resumo.custoBrlCentavos),
          provedorFinal: resumo.provedorFinal,
        },
      ]),
    );
  }

  async cotacaoVigente(): Promise<CotacaoPlataforma> {
    const { cotacao, desatualizada } = await this.consultarCotacao.executar();
    return {
      valor: cotacao.formatar(),
      referenciaEm: cotacao.dataTexto(),
      origem: cotacao.origem,
      desatualizada,
    };
  }

  async registrarCotacao(cotacao: CotacaoInformada, ator: AtorPlataforma): Promise<void> {
    await this.registrarCotacaoDolar.executar({
      valor: cotacao.valor,
      informadaEm: cotacao.referenciaEm,
      ator,
    });
  }
}
