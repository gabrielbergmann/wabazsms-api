import { formatarTelefone } from './evento-pedido';
import { NOME_NIVEL } from './nivel';
import type { Pedido } from './pedido.entidade';

export interface TextoNotificacao {
  titulo: string;
  mensagem: string;
}

/** RF26: aviso de código recebido, sem o código no texto (RNF06). */
export function textoCodigoRecebido(pedido: Pedido): TextoNotificacao {
  return {
    titulo: 'Código recebido',
    mensagem: `O código do número ${formatarTelefone(pedido.numeroTelefone ?? '')} chegou.`,
  };
}

/** RF26: aviso de pedido expirado, com o valor devolvido ao saldo. */
export function textoExpirado(pedido: Pedido): TextoNotificacao {
  const numero = formatarTelefone(pedido.numeroTelefone ?? '');
  return {
    titulo: 'Pedido expirado',
    mensagem: `O pedido ${NOME_NIVEL[pedido.nivel]} do número ${numero} terminou sem código. ${pedido.preco.formatar()} voltaram para o seu saldo.`,
  };
}
