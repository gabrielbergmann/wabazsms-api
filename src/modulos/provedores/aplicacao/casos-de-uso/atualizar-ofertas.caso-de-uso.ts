import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { ErroProvedor } from '../../dominio/erro-provedor';
import type { Provedor } from '../../dominio/provedor.entidade';
import { calcularTaxaEntrega } from '../../dominio/taxa-entrega';
import { CACHE_OFERTAS, type CacheOfertasPorta } from '../portas/cache-ofertas.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import {
  type EstatisticaProvedor,
  TENTATIVA_REPOSITORIO,
  type TentativaRepositorio,
} from '../portas/tentativa.repositorio';
import { ConsultarCotacaoVigenteCasoDeUso } from './consultar-cotacao-vigente.caso-de-uso';
import { RegistrarFalhaProvedorCasoDeUso } from './registrar-falha-provedor.caso-de-uso';
import { RegistrarSucessoProvedorCasoDeUso } from './registrar-sucesso-provedor.caso-de-uso';

const UM_DIA_MS = 86_400_000;

export interface ResultadoOfertas {
  atualizados: string[];
  falhas: string[];
}

/**
 * Atualiza o cache de ofertas e de taxa de entrega dos provedores que podem rotear (fluxo 5;
 * RF05, RF08). Cada fornecedor é consultado em paralelo e isolado: erro conta falha (RF23) e
 * deixa a chave anterior expirar, para o roteador tratá-lo como indisponível (RF06).
 */
@Injectable()
export class AtualizarOfertasCasoDeUso {
  constructor(
    private readonly cotacaoVigente: ConsultarCotacaoVigenteCasoDeUso,
    private readonly registrarFalha: RegistrarFalhaProvedorCasoDeUso,
    private readonly registrarSucesso: RegistrarSucessoProvedorCasoDeUso,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(CACHE_OFERTAS) private readonly cache: CacheOfertasPorta,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(): Promise<ResultadoOfertas> {
    const agora = this.relogio.agora();
    const elegiveis = (await this.provedores.listar()).filter(
      (provedor) =>
        provedor.podeRotear(agora) && this.registro.disponivelNoAmbiente(provedor.codigo),
    );
    if (elegiveis.length === 0) return { atualizados: [], falhas: [] };
    const desde = new Date(agora.getTime() - this.opcoes.taxaEntregaDias * UM_DIA_MS);
    const [{ cotacao }, estatisticas] = await Promise.all([
      this.cotacaoVigente.executar(),
      this.tentativas.estatisticasDesde(desde),
    ]);

    const resultados = await Promise.all(
      elegiveis.map((provedor) => this.atualizar(provedor, cotacao, estatisticas.get(provedor.id))),
    );
    return {
      atualizados: elegiveis.filter((_, i) => resultados[i] === true).map((p) => p.codigo),
      falhas: elegiveis.filter((_, i) => resultados[i] !== true).map((p) => p.codigo),
    };
  }

  private async atualizar(
    provedor: Provedor,
    cotacao: CotacaoDolar,
    estatistica: EstatisticaProvedor | undefined,
  ): Promise<boolean> {
    const ttl = this.opcoes.ofertasTtlSegundos;
    let taxaDeclarada: number | null = null;
    let sucesso = false;
    try {
      const oferta = await this.registro.adaptadorPara(provedor).consultarOferta();
      const emDolar = oferta.custo.moeda === 'USD';
      const custoPremiumBrl =
        oferta.custoPremium === null
          ? null
          : cotacao.converterParaReais(oferta.custoPremium).centavos;
      await this.cache.gravarOferta(
        provedor.codigo,
        {
          disponivel: oferta.disponivel,
          quantidade: oferta.quantidade,
          custoCentavos: oferta.custo.centavos,
          moeda: oferta.custo.moeda,
          custoBrlCentavos: cotacao.converterParaReais(oferta.custo).centavos,
          custoPremiumCentavos: oferta.custoPremium?.centavos ?? null,
          custoPremiumBrlCentavos: custoPremiumBrl,
          cotacaoMicro: emDolar ? cotacao.micro : null,
          atualizadaEm: this.relogio.agora(),
        },
        ttl,
      );
      taxaDeclarada = oferta.taxaDeclarada;
      sucesso = true;
      await this.registrarSucesso.executar(provedor);
    } catch (erro) {
      if (!(erro instanceof ErroProvedor)) throw erro;
      await this.registrarFalha.executar({ provedorId: provedor.id, categoria: erro.categoria });
    }
    await this.cache.gravarTaxa(
      provedor.codigo,
      calcularTaxaEntrega({
        sucessos: estatistica?.comCodigo ?? 0,
        falhas: estatistica?.semCodigo ?? 0,
        taxaDeclarada,
        amostraMinima: this.opcoes.amostraMinima,
        taxaPadraoPercentual: this.opcoes.taxaPadraoPercentual,
      }),
      ttl,
    );
    return sucesso;
  }
}
