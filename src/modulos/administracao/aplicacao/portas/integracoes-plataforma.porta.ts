export const INTEGRACOES_PLATAFORMA = Symbol('INTEGRACOES_PLATAFORMA');

/** Ativação na WABA de um pedido (007), sem PIN. */
export interface AtivacaoWabaPlataforma {
  id: string;
  etapa: string;
  status: string;
  nomeExibicao: string;
  numeroTelefone: string | null;
  erro: { codigo: string; mensagem: string } | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Meta (007) e chaves de API (009) pelos casos de uso exportados dos donos. */
export interface IntegracoesPlataformaPorta {
  /** BMs conectadas; `null` com a integração com a Meta desativada. */
  contarBms(organizacaoId: string): Promise<number | null>;
  /** `null` sem ativação ou com a integração com a Meta desativada. */
  ativacaoDoPedido(organizacaoId: string, pedidoId: string): Promise<AtivacaoWabaPlataforma | null>;
  contarChavesAtivas(organizacaoId: string): Promise<number>;
}
