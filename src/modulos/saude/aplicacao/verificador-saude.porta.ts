export const VERIFICADORES_SAUDE = Symbol('VERIFICADORES_SAUDE');

export type NomeDependencia = 'banco' | 'redis';

/** Verifica uma dependência; `false` ou erro contam como falha. */
export interface VerificadorSaude {
  readonly nome: NomeDependencia;
  verificar(): Promise<boolean>;
}
