import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Moeda } from '../../../../compartilhado/dominio/dinheiro';
import {
  CATALOGO_PROVEDORES,
  CODIGOS_PROVEDOR,
  type CodigoProvedor,
} from '../../dominio/codigo-provedor';
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import type { MotivoRetirada } from '../../dominio/provedor.entidade';
import { calcularTaxaEntrega, type TaxaEntrega } from '../../dominio/taxa-entrega';
import { CACHE_OFERTAS, type CacheOfertasPorta } from '../portas/cache-ofertas.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import {
  VALIDADOR_CONFIGURACAO,
  type ValidadorConfiguracaoPorta,
} from '../portas/validador-configuracao.porta';

const UM_DIA_MS = 86_400_000;

/** Resumo de um provedor para o painel (RF27; contrato que a 010 expõe). Valores em JSON. */
export interface ProvedorResumo {
  /** Id da linha em `provedores`; `null` quando não configurado (spec 010). */
  id: string | null;
  codigo: CodigoProvedor;
  nome: string;
  /** `false` quando ainda não há linha em `provedores` ("não configurado"). */
  configurado: boolean;
  ativo: boolean;
  prioridade: number;
  credencialConfigurada: boolean;
  segredoWebhookConfigurado: boolean;
  tokenWebhookGerado: boolean;
  configuracao: Record<string, unknown>;
  retiradoAte: string | null;
  motivoRetirada: MotivoRetirada | null;
  saldo: {
    valorCentavos: number;
    moeda: Moeda;
    valorBrlCentavos: number;
    lidoEm: string;
  } | null;
  oferta: {
    disponivel: boolean;
    quantidade: number | null;
    custoCentavos: number;
    moeda: Moeda;
    custoBrlCentavos: number;
    custoPremiumBrlCentavos: number | null;
    cotacao: string | null;
    atualizadaEm: string;
  } | null;
  taxaEntrega: TaxaEntrega;
  ultimos7Dias: { tentativas: number; comCodigo: number; custoSemCodigoBrlCentavos: number };
  capacidades: {
    suportaNovoSms: boolean;
    suportaPremium: boolean;
    recebeWebhook: boolean;
    cancelamentoMinimoSegundos: number;
    janelaMaximaSegundos: number;
  };
}

/** Lista os cinco provedores do catálogo com saúde, oferta, taxa e resumo de 7 dias (RF27). */
@Injectable()
export class ListarProvedoresCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(CACHE_OFERTAS) private readonly cache: CacheOfertasPorta,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(VALIDADOR_CONFIGURACAO) private readonly validador: ValidadorConfiguracaoPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(): Promise<ProvedorResumo[]> {
    const agora = this.relogio.agora();
    const desde = new Date(agora.getTime() - this.opcoes.taxaEntregaDias * UM_DIA_MS);
    const [linhas, ofertas, taxas, estatisticas] = await Promise.all([
      this.provedores.listar(),
      this.cache.lerOfertas(CODIGOS_PROVEDOR),
      this.cache.lerTaxas(CODIGOS_PROVEDOR),
      this.tentativas.estatisticasDesde(desde),
    ]);
    const porCodigo = new Map(linhas.map((provedor) => [provedor.codigo, provedor]));

    return CODIGOS_PROVEDOR.map((codigo): ProvedorResumo => {
      const provedor = porCodigo.get(codigo);
      const dados = provedor?.dados;
      const configuracao = dados?.configuracao ?? this.validador.normalizar(codigo, {}, {});
      const capacidades = this.registro.capacidadesDe(codigo, configuracao);
      const estatistica = provedor === undefined ? undefined : estatisticas.get(provedor.id);
      const oferta = ofertas.get(codigo);
      const comCodigo = estatistica?.comCodigo ?? 0;
      const semCodigo = estatistica?.semCodigo ?? 0;
      return {
        id: provedor?.id ?? null,
        codigo,
        nome: dados?.nome ?? CATALOGO_PROVEDORES[codigo].nome,
        configurado: provedor !== undefined,
        ativo: dados?.ativo ?? false,
        prioridade: dados?.prioridade ?? CATALOGO_PROVEDORES[codigo].prioridadeInicial,
        credencialConfigurada: (dados?.credencialCifrada ?? null) !== null,
        segredoWebhookConfigurado: (dados?.segredoWebhookCifrado ?? null) !== null,
        tokenWebhookGerado: (dados?.tokenWebhookHash ?? null) !== null,
        configuracao,
        retiradoAte:
          provedor?.estaRetirado(agora) === true
            ? (dados?.retiradoAte?.toISOString() ?? null)
            : null,
        motivoRetirada:
          provedor?.estaRetirado(agora) === true ? (dados?.motivoRetirada ?? null) : null,
        saldo:
          dados?.saldo === null || dados?.saldo === undefined
            ? null
            : {
                valorCentavos: Number(dados.saldo.centavos),
                moeda: dados.saldo.moeda,
                valorBrlCentavos: Number(dados.saldo.brlCentavos),
                lidoEm: dados.saldo.lidoEm.toISOString(),
              },
        oferta:
          oferta === undefined
            ? null
            : {
                disponivel: oferta.disponivel,
                quantidade: oferta.quantidade,
                custoCentavos: Number(oferta.custoCentavos),
                moeda: oferta.moeda,
                custoBrlCentavos: Number(oferta.custoBrlCentavos),
                custoPremiumBrlCentavos:
                  oferta.custoPremiumBrlCentavos === null
                    ? null
                    : Number(oferta.custoPremiumBrlCentavos),
                cotacao:
                  oferta.cotacaoMicro === null
                    ? null
                    : CotacaoDolar.formatarMicro(oferta.cotacaoMicro),
                atualizadaEm: oferta.atualizadaEm.toISOString(),
              },
        taxaEntrega:
          taxas.get(codigo) ??
          calcularTaxaEntrega({
            sucessos: comCodigo,
            falhas: semCodigo,
            taxaDeclarada: null,
            amostraMinima: this.opcoes.amostraMinima,
            taxaPadraoPercentual: this.opcoes.taxaPadraoPercentual,
          }),
        ultimos7Dias: {
          tentativas: estatistica?.tentativas ?? 0,
          comCodigo,
          custoSemCodigoBrlCentavos: Number(estatistica?.custoSemCodigoBrlCentavos ?? 0n),
        },
        capacidades: {
          suportaNovoSms: capacidades.suportaNovoSms,
          suportaPremium: capacidades.suportaPremium,
          recebeWebhook: capacidades.recebeWebhook,
          cancelamentoMinimoSegundos: capacidades.cancelamentoMinimoSegundos,
          janelaMaximaSegundos: capacidades.janelaMaximaSegundos,
        },
      };
    });
  }
}
