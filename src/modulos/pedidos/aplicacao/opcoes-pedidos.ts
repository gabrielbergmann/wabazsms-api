import type { NivelPedido } from '../dominio/nivel';

export const OPCOES_PEDIDOS = Symbol('OPCOES_PEDIDOS');

/** Variáveis `PEDIDOS_*` da spec 006 (seção Configuração). */
export interface OpcoesPedidos {
  janelaSegundos: number;
  tentativasPorNivel: Readonly<Record<NivelPedido, number>>;
  limiteEmAndamento: number;
  orcamentoObterNumeroMs: number;
  /** Janela mínima restante para trocar de fornecedor (RF14). */
  tempoMinimoTentativaSegundos: number;
  novoSmsIntervaloSegundos: number;
  retencaoCodigoDias: number;
  varreduraIntervaloSegundos: number;
}
