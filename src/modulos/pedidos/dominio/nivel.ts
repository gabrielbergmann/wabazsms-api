/** Nível do pedido (DP-02): define preço, tentativas e a estratégia de roteamento da 005. */
export const NIVEIS_PEDIDO = ['BRONZE', 'SILVER', 'GOLD'] as const;

export type NivelPedido = (typeof NIVEIS_PEDIDO)[number];

/** Nome exibido nas mensagens ("pedido Silver"). */
export const NOME_NIVEL: Readonly<Record<NivelPedido, string>> = {
  BRONZE: 'Bronze',
  SILVER: 'Silver',
  GOLD: 'Gold',
};

/**
 * Texto do aviso de venda concluída (RF-PED-08, ADR-012 do produto), mostrado antes da compra
 * e aceito no pedido (`aceiteVendaConcluida`).
 */
export const AVISO_VENDA_CONCLUIDA =
  'Quando o código chega, a compra está concluída e o valor é cobrado, mesmo que o WhatsApp ou a Meta recusem ou bloqueiem o número depois. Se o código não chegar dentro da janela, o valor volta inteiro para o seu saldo.';
