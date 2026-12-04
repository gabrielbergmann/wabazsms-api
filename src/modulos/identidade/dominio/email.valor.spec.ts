import { describe, expect, it } from '@jest/globals';
import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { Email } from './email.valor';

describe('Email', () => {
  it('normaliza espacos e maiusculas', () => {
    expect(Email.criar('  Maria@Exemplo.COM.br ').valor).toBe('maria@exemplo.com.br');
  });

  it.each(['sem-arroba', 'a@b', 'com espaco@x.com', `${'a'.repeat(250)}@x.com`])(
    'recusa %s',
    (bruto) => {
      expect(() => Email.criar(bruto)).toThrow(ErroValidacao);
    },
  );
});
