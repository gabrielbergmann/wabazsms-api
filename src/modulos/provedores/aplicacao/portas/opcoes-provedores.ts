export const OPCOES_PROVEDORES = Symbol('OPCOES_PROVEDORES');

/** Configuração do módulo, lida das variáveis de ambiente (spec 005, seção Configuração). */
export interface OpcoesProvedores {
  producao: boolean;
  apiUrl: string;
  ofertasTtlSegundos: number;
  saldoAlertaCentavos: bigint;
  falhasParaRetirada: number;
  retiradaSegundos: number;
  webhookToleranciaSegundos: number;
  taxaEntregaDias: number;
  amostraMinima: number;
  taxaPadraoPercentual: number;
  cotacaoInicial: { valor: string; data: string };
  cotacaoDiasAviso: number;
  retencaoCodigoDias: number;
  /** Intervalo para repetir cancelamento ou conclusão pendente no fornecedor. */
  repeticaoSegundos: number;
}
