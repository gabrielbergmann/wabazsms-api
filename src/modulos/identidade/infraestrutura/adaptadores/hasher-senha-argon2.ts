import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import type { HasherSenhaPorta } from '../../aplicacao/portas/hasher-senha.porta';

export interface ParametrosArgon2 {
  memoriaKib: number;
  iteracoes: number;
  paralelismo: number;
}

const VERSAO_ARGON2 = 19;
const TAMANHO_SAL = 16;
const TAMANHO_HASH = 32;
const FORMATO_PHC =
  /^\$argon2id\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

interface HashLido {
  versao: number;
  parametros: ParametrosArgon2;
  sal: Buffer;
  hash: Buffer;
}

function semPreenchimento(bytes: Buffer): string {
  return bytes.toString('base64').replace(/=+$/, '');
}

function lerPhc(texto: string): HashLido | null {
  const partes = FORMATO_PHC.exec(texto);
  if (partes === null) return null;
  const [, versao, memoria, iteracoes, paralelismo, sal, hash] = partes;
  return {
    versao: Number(versao),
    parametros: {
      memoriaKib: Number(memoria),
      iteracoes: Number(iteracoes),
      paralelismo: Number(paralelismo),
    },
    sal: Buffer.from(sal ?? '', 'base64'),
    hash: Buffer.from(hash ?? '', 'base64'),
  };
}

function derivar(
  texto: string,
  sal: Buffer,
  parametros: ParametrosArgon2,
  tamanho: number,
): Promise<Buffer> {
  return new Promise((resolver, rejeitar) => {
    argon2(
      'argon2id',
      {
        message: texto,
        nonce: sal,
        parallelism: parametros.paralelismo,
        tagLength: tamanho,
        memory: parametros.memoriaKib,
        passes: parametros.iteracoes,
      },
      (erro, chave) => {
        if (erro === null) resolver(chave);
        else rejeitar(erro);
      },
    );
  });
}

/** argon2id com a API nativa do Node, no formato PHC (ADR-005 da spec 002). */
export class HasherSenhaArgon2 implements HasherSenhaPorta {
  constructor(private readonly parametros: ParametrosArgon2) {}

  async gerar(texto: string): Promise<string> {
    const sal = randomBytes(TAMANHO_SAL);
    const hash = await derivar(texto, sal, this.parametros, TAMANHO_HASH);
    const { memoriaKib, iteracoes, paralelismo } = this.parametros;
    const parametros = `m=${memoriaKib},t=${iteracoes},p=${paralelismo}`;
    return `$argon2id$v=${VERSAO_ARGON2}$${parametros}$${semPreenchimento(sal)}$${semPreenchimento(hash)}`;
  }

  async verificar(hashGuardado: string, texto: string): Promise<boolean> {
    const lido = lerPhc(hashGuardado);
    if (lido?.versao !== VERSAO_ARGON2 || lido.hash.length === 0) return false;
    const calculado = await derivar(texto, lido.sal, lido.parametros, lido.hash.length);
    return timingSafeEqual(calculado, lido.hash);
  }

  precisaRehash(hashGuardado: string): boolean {
    const lido = lerPhc(hashGuardado);
    if (lido === null) return true;
    return (
      lido.versao !== VERSAO_ARGON2 ||
      lido.parametros.memoriaKib !== this.parametros.memoriaKib ||
      lido.parametros.iteracoes !== this.parametros.iteracoes ||
      lido.parametros.paralelismo !== this.parametros.paralelismo ||
      lido.hash.length !== TAMANHO_HASH
    );
  }
}
