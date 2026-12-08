export const TOKEN_PREVIA = Symbol('TOKEN_PREVIA');

/** Token aleatório da prévia (ADR-002), guardado com validade e ligado ao slug. */
export interface TokenPreviaPorta {
  gerar(landingId: string, slug: string, validadeSegundos: number): Promise<string>;
  /** Id da landing se o token vale para aquele slug; senão `null`. */
  validar(token: string, slug: string): Promise<string | null>;
}
