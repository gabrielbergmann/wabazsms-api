export const ATIVACAO_WABA_PORTA = Symbol('ATIVACAO_WABA_PORTA');

export interface PreparacaoAtivacaoWaba {
  organizacaoId: string;
  pedidoId: string;
  usuarioId: string;
  wabaId: string;
  nomeExibicao: string;
}

/**
 * Ponto de extensão da ativação na WABA (RF27, ADR-007). Chamado na transação de criação do
 * pedido, depois de gravá-lo: recusa desfaz a criação inteira. O adaptador é o da spec 007
 * (`AtivacaoWabaMetaAdaptador`).
 */
export interface AtivacaoWabaPorta {
  preparar(entrada: PreparacaoAtivacaoWaba): Promise<void>;
}
