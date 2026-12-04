import { describe, expect, it } from '@jest/globals';
import { GeradorIdUuidV7 } from './gerador-id-uuid-v7';
import { RelogioSistema } from './relogio-sistema';

describe('GeradorIdUuidV7', () => {
  it('gera UUID versao 7 ordenavel no tempo', () => {
    const gerador = new GeradorIdUuidV7();
    const id = gerador.gerar();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(gerador.gerar()).not.toBe(id);
  });
});

describe('RelogioSistema', () => {
  it('devolve a hora atual', () => {
    const antes = Date.now();
    expect(new RelogioSistema().agora().getTime()).toBeGreaterThanOrEqual(antes);
  });
});
