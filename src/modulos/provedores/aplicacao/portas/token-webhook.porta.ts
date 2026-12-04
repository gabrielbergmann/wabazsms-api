export const TOKEN_WEBHOOK = Symbol('TOKEN_WEBHOOK');

/** Token secreto do webhook da OnlineSim (RF28): só o hash vai para o banco. */
export interface TokenWebhookPorta {
  gerar(): { token: string; hash: string };
  /** Compara o hash do token recebido com o guardado, em tempo constante. */
  confere(token: string, hash: string): boolean;
}
