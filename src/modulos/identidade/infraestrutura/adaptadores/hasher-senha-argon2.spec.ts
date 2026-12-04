import { describe, expect, it } from '@jest/globals';
import { HasherSenhaArgon2 } from './hasher-senha-argon2';

// Parâmetros baixos só para o teste ser rápido; produção usa os do ambiente (ADR-005).
const PARAMETROS = { memoriaKib: 1024, iteracoes: 1, paralelismo: 1 };

describe('HasherSenhaArgon2', () => {
  const hasher = new HasherSenhaArgon2(PARAMETROS);

  it('gera argon2id no formato PHC com sal aleatório', async () => {
    const hash = await hasher.gerar('senha-forte-de-teste');
    expect(hash).toMatch(
      /^\$argon2id\$v=19\$m=1024,t=1,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
    );
    expect(await hasher.gerar('senha-forte-de-teste')).not.toBe(hash);
  });

  it('verifica a senha certa e recusa a errada', async () => {
    const hash = await hasher.gerar('senha-forte-de-teste');
    expect(await hasher.verificar(hash, 'senha-forte-de-teste')).toBe(true);
    expect(await hasher.verificar(hash, 'senha-forte-de-testE')).toBe(false);
  });

  it('recusa hash malformado ou de outra versão sem lançar', async () => {
    expect(await hasher.verificar('texto-qualquer', 'x')).toBe(false);
    expect(await hasher.verificar('$argon2id$v=16$m=1024,t=1,p=1$c2FsdHNhbHQ$aGFzaA', 'x')).toBe(
      false,
    );
  });

  it('pede rehash quando os parâmetros mudam', async () => {
    const hash = await hasher.gerar('senha-forte-de-teste');
    expect(hasher.precisaRehash(hash)).toBe(false);
    expect(new HasherSenhaArgon2({ ...PARAMETROS, iteracoes: 2 }).precisaRehash(hash)).toBe(true);
    expect(new HasherSenhaArgon2({ ...PARAMETROS, memoriaKib: 2048 }).precisaRehash(hash)).toBe(
      true,
    );
    expect(new HasherSenhaArgon2({ ...PARAMETROS, paralelismo: 2 }).precisaRehash(hash)).toBe(true);
    expect(hasher.precisaRehash('lixo')).toBe(true);
    // Um hash antigo com outros parâmetros continua verificando.
    expect(
      await new HasherSenhaArgon2({ ...PARAMETROS, iteracoes: 2 }).verificar(
        hash,
        'senha-forte-de-teste',
      ),
    ).toBe(true);
  });
});
