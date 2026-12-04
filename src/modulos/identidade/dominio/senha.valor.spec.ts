import { describe, expect, it } from '@jest/globals';
import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { Senha, SENHA_TAMANHO_MAXIMO, SENHA_TAMANHO_MINIMO } from './senha.valor';

function camposDoErro(acao: () => unknown): string[] {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroValidacao) return erro.erros.map((item) => item.campo);
    throw erro;
  }
  throw new Error('deveria recusar');
}

describe('Senha', () => {
  it('aceita de 12 a 128 caracteres sem regra de composicao', () => {
    expect(Senha.criar('a'.repeat(SENHA_TAMANHO_MINIMO), 'x@y.com').texto).toHaveLength(12);
    expect(Senha.criar('a'.repeat(SENHA_TAMANHO_MAXIMO), 'x@y.com').texto).toHaveLength(128);
  });

  it('conta caracteres e nao unidades UTF-16', () => {
    expect(Senha.criar('😀'.repeat(12), 'x@y.com').texto).toBe('😀'.repeat(12));
    expect(camposDoErro(() => Senha.criar('😀'.repeat(11), 'x@y.com'))).toEqual(['senha']);
  });

  it('recusa curta, longa ou igual ao e-mail, sempre no campo senha', () => {
    expect(camposDoErro(() => Senha.criar('a'.repeat(11), 'x@y.com'))).toEqual(['senha']);
    expect(camposDoErro(() => Senha.criar('a'.repeat(129), 'x@y.com'))).toEqual(['senha']);
    expect(
      camposDoErro(() => Senha.criar(' Maria.Souza@Exemplo.com ', 'maria.souza@exemplo.com')),
    ).toEqual(['senha']);
  });
});
