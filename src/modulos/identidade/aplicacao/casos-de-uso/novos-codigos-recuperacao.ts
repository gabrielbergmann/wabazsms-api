import type { GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  BYTES_POR_CODIGO_RECUPERACAO,
  CodigoRecuperacao,
  QUANTIDADE_CODIGOS_RECUPERACAO,
} from '../../dominio/codigo-recuperacao.valor';
import type { NovoCodigoRecuperacao } from '../portas/codigo-recuperacao.repositorio';
import type { GeradorTokenPorta } from '../portas/gerador-token.porta';
import type { HasherSenhaPorta } from '../portas/hasher-senha.porta';

export interface CodigosGerados {
  /** Mostrados uma única vez ao usuário. */
  textos: string[];
  /** O que se guarda: só os hashes. */
  guardar: NovoCodigoRecuperacao[];
}

/** Gera 10 códigos distintos no formato `XXXXX-XXXXX` e os hashes argon2id (RF33, RF34). */
export async function gerarCodigosRecuperacao(dependencias: {
  geradorToken: GeradorTokenPorta;
  hasher: HasherSenhaPorta;
  geradorId: GeradorId;
}): Promise<CodigosGerados> {
  const textos = new Set<string>();
  while (textos.size < QUANTIDADE_CODIGOS_RECUPERACAO) {
    textos.add(
      CodigoRecuperacao.deBytes(
        dependencias.geradorToken.bytesAleatorios(BYTES_POR_CODIGO_RECUPERACAO),
      ),
    );
  }
  const lista = [...textos];
  const hashes = await Promise.all(lista.map((texto) => dependencias.hasher.gerar(texto)));
  return {
    textos: lista,
    guardar: hashes.map((hash) => ({ id: dependencias.geradorId.gerar(), hash })),
  };
}
