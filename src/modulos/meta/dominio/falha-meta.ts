/**
 * Falha de uma chamada à Graph API, lançada pela `MetaGraphPorta`. Guarda só o que serve para
 * decidir (código, subcódigo, status HTTP) e o motivo para mostrar ao cliente, já sem segredos
 * (RF06, ADR-023). O motivo nunca entra em `message`, que pode ir ao log.
 */
export class FalhaMeta extends Error {
  override readonly name = 'FalhaMeta';

  constructor(
    readonly operacao: string,
    /** `error.code` da Meta; `null` em falha de rede, tempo esgotado ou corpo ilegível. */
    readonly codigo: number | null,
    readonly subcodigo: number | null,
    /** Status HTTP; `null` em falha de rede ou tempo esgotado. */
    readonly statusHttp: number | null,
    /** Explicação da Meta, sem segredos; `null` quando ela não informou. */
    readonly motivo: string | null = null,
  ) {
    super(`FALHA_META:${operacao}:${String(codigo)}`);
  }
}
