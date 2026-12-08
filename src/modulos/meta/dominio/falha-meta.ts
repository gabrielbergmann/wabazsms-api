/**
 * Falha de uma chamada à Graph API, lançada pela `MetaGraphPorta`. Guarda só o que serve para
 * decidir (código, subcódigo, status HTTP, se é transitória); nunca o texto cru da Meta, que
 * pode citar o token ou o número (RF06).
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
  ) {
    super(`FALHA_META:${operacao}:${String(codigo)}`);
  }
}
