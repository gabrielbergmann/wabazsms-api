import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type { PedidoExtensao } from '../aplicacao/portas/pedidos-extensao.porta';
import { ExtensaoErros } from '../dominio/extensao.erros';
import type { ListaPedidosExtensaoResposta } from './extensao.esquemas';

/** Organização da sessão (a guarda de permissão já conferiu o vínculo). */
export function organizacaoAtiva(usuario: UsuarioAutenticado): string {
  if (usuario.organizacaoId === null) throw ExtensaoErros.semOrganizacaoAtiva();
  return usuario.organizacaoId;
}

/** Só os seis campos do contrato, um a um: campo novo no pedido nunca vaza por aqui (RF13). */
export function paraListaPedidosExtensao(
  pedidos: readonly PedidoExtensao[],
): ListaPedidosExtensaoResposta {
  return {
    itens: pedidos.map((pedido) => ({
      id: pedido.id,
      numeroTelefone: pedido.numeroTelefone,
      status: pedido.status,
      codigoRecebido: pedido.codigoRecebido,
      codigoRecebidoEm: pedido.codigoRecebidoEm?.toISOString() ?? null,
      janelaExpiraEm: pedido.janelaExpiraEm.toISOString(),
    })),
  };
}
