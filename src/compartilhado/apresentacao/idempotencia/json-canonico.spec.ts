import { describe, expect, it } from '@jest/globals';
import { jsonCanonico } from './json-canonico';

describe('jsonCanonico', () => {
  it('ordena chaves em todos os niveis e preserva a ordem dos arrays', () => {
    expect(jsonCanonico({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } })).toBe(
      '{"a":{"c":null,"d":[3,{"y":2,"z":1}]},"b":1}',
    );
  });

  it('gera o mesmo texto para objetos com ordem diferente', () => {
    expect(jsonCanonico({ x: 1, y: 2 })).toBe(jsonCanonico({ y: 2, x: 1 }));
  });

  it('trata corpo ausente como texto vazio', () => {
    expect(jsonCanonico(undefined)).toBe('');
    expect(jsonCanonico('texto')).toBe('"texto"');
  });
});
