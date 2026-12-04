export const CIFRADOR = Symbol('CIFRADOR');

/**
 * Cifra segredos de terceiros guardados no banco (RNF-05): AES-256-GCM com a chave mestra.
 * O texto cifrado leva a versão da chave. `contexto` (opcional) amarra o segredo ao registro
 * dono dele (ex.: `meta-token:<bmId>`): decifrar com outro contexto falha.
 */
export interface Cifrador {
  cifrar(texto: string, contexto?: string): string;
  decifrar(cifrado: string, contexto?: string): string;
}
