import type { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { FalhaMeta } from '../../dominio/falha-meta';
import { MetaErros } from '../../dominio/meta.erros';
import { traduzirFalhaMeta } from '../../dominio/tradutor-erro-meta';

/**
 * Chamada de gestão feita durante uma requisição do app (conexão): falha transitória vira
 * `META_INDISPONIVEL` (503); recusa vira o erro de negócio de `recusa`.
 */
export async function chamarMetaNaRequisicao<T>(
  operacao: string,
  chamada: () => Promise<T>,
  recusa: () => ErroDominio,
): Promise<T> {
  try {
    return await chamada();
  } catch (erro) {
    if (!(erro instanceof FalhaMeta)) throw erro;
    throw traduzirFalhaMeta(erro, 'GESTAO').classe === 'TRANSITORIA'
      ? MetaErros.indisponivel(operacao)
      : recusa();
  }
}
