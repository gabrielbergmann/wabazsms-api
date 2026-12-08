import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';

export const CARTEIRA_PEDIDOS = Symbol('CARTEIRA_PEDIDOS');

/** Quem pediu a movimentação: o usuário do app, a chave da API pública ou o sistema. */
export type AutorMovimento =
  | { tipo: 'USUARIO'; id: string }
  | { tipo: 'CHAVE_API'; id: string }
  | { tipo: 'SISTEMA'; id: null };

export interface MovimentoPedido {
  organizacaoId: string;
  pedidoId: string;
  descricao: string;
  autor: AutorMovimento;
}

/**
 * O que `pedidos` usa da `carteira` (casos de uso exportados pela 004), sempre com a
 * referência `{ PEDIDO, id }`. Reserva, captura e liberação são idempotentes por pedido.
 */
export interface CarteiraPedidosPorta {
  /** Saldo insuficiente: `CARTEIRA_SALDO_INSUFICIENTE` com `faltaCentavos`. */
  reservar(movimento: MovimentoPedido & { valor: Dinheiro }): Promise<void>;
  capturar(movimento: MovimentoPedido): Promise<void>;
  liberar(movimento: MovimentoPedido): Promise<void>;
  estornar(entrada: {
    organizacaoId: string;
    pedidoId: string;
    valor: Dinheiro;
    motivo: string;
    autorUsuarioId: string;
    ip?: string;
    rastreio?: string;
  }): Promise<EstornoCarteira>;
}

/** Resultado do estorno na carteira: o lançamento gravado e o saldo disponível depois. */
export interface EstornoCarteira {
  lancamentoId: string;
  saldoDisponivel: Dinheiro;
}
