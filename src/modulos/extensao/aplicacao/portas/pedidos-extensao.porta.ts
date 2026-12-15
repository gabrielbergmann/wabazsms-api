export const PEDIDOS_EXTENSAO = Symbol('PEDIDOS_EXTENSAO');

/** Únicos status que a extensão enxerga (RF12). */
export const STATUS_PEDIDO_EXTENSAO = ['AGUARDANDO_CODIGO', 'CODIGO_RECEBIDO'] as const;
export type StatusPedidoExtensao = (typeof STATUS_PEDIDO_EXTENSAO)[number];

/** Tudo o que a extensão recebe de um pedido; nenhum outro campo sai daqui (RF13). */
export interface PedidoExtensao {
  id: string;
  numeroTelefone: string | null;
  status: StatusPedidoExtensao;
  codigoRecebido: string | null;
  codigoRecebidoEm: Date | null;
  janelaExpiraEm: Date;
}

/** Leitura dos pedidos abertos pelo módulo pedidos (spec 006). */
export interface PedidosExtensaoPorta {
  /** Da organização, do mais novo para o mais antigo. */
  listarAbertos(organizacaoId: string, maximo: number): Promise<PedidoExtensao[]>;
}
