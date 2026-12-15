import type { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { FalhaMeta } from '../../dominio/falha-meta';
import { MetaErros } from '../../dominio/meta.erros';
import { traduzirFalhaMeta } from '../../dominio/tradutor-erro-meta';

/**
 * `null` quando a Meta recusa uma leitura que não é essencial (permissão ou pedido recusado).
 * Token inválido e falha transitória continuam subindo (RF11, RF21).
 */
export async function lerMetaSePermitido<T>(chamada: () => Promise<T>): Promise<T | null> {
  try {
    return await chamada();
  } catch (erro) {
    if (!(erro instanceof FalhaMeta)) throw erro;
    const traduzida = traduzirFalhaMeta(erro, 'GESTAO');
    const recusada =
      traduzida.classe === 'PERMANENTE' ||
      (traduzida.classe === 'REAUTORIZACAO' && traduzida.motivo === 'PERMISSAO_REMOVIDA');
    if (!recusada) throw erro;
    return null;
  }
}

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
