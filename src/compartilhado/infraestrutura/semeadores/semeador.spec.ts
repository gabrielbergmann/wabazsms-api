import { describe, expect, it } from '@jest/globals';
import { ehUrlLocal } from './semeador';

describe('ehUrlLocal', () => {
  it('aceita localhost e loopback', () => {
    expect(ehUrlLocal('postgresql://u:s@localhost:54329/wabazsms')).toBe(true);
    expect(ehUrlLocal('postgresql://u:s@127.0.0.1:54329/wabazsms')).toBe(true);
    expect(ehUrlLocal('http://[::1]:9300')).toBe(true);
  });

  it('recusa host remoto e url invalida', () => {
    expect(ehUrlLocal('postgresql://u:s@banco.exemplo.com:5432/wabazsms')).toBe(false);
    expect(ehUrlLocal('nao e url')).toBe(false);
  });
});
