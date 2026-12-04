import { describe, expect, it } from '@jest/globals';
import { opcoesRedisDaUrl } from './opcoes-redis';

describe('opcoesRedisDaUrl', () => {
  it('converte url simples', () => {
    expect(opcoesRedisDaUrl('redis://localhost:63799')).toEqual({ host: 'localhost', port: 63799 });
  });

  it('converte usuario, senha, banco e tls', () => {
    expect(opcoesRedisDaUrl('rediss://usuario:s%40nha@redis.interno/2')).toEqual({
      host: 'redis.interno',
      port: 6379,
      username: 'usuario',
      password: 's@nha',
      db: 2,
      tls: {},
    });
  });
});
