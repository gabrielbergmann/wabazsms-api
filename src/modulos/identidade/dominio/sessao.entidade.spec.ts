import { describe, expect, it } from '@jest/globals';
import { Sessao } from './sessao.entidade';

const PRAZOS = { duracaoSegundos: 7 * 86400, inatividadeSegundos: 86400 };
const AGORA = new Date('2026-12-03T12:00:00Z');
const mais = (segundos: number): Date => new Date(AGORA.getTime() + segundos * 1000);

function criar(): Sessao {
  return Sessao.criar(
    {
      id: 's1',
      hashToken: 'h1',
      usuarioId: 'u1',
      organizacaoAtivaId: null,
      segundoFatorVerificado: false,
      ip: '127.0.0.1',
      agenteUsuario: 'jest',
      agora: AGORA,
    },
    PRAZOS,
  );
}

describe('Sessao', () => {
  it('vence por inatividade de 24 h e pelo fim absoluto de 7 dias', () => {
    const sessao = criar();
    expect(sessao.expiraEm).toEqual(mais(7 * 86400));
    expect(sessao.estaVigente(mais(86399), PRAZOS)).toBe(true);
    expect(sessao.estaVigente(mais(86400), PRAZOS)).toBe(false);

    sessao.registrarUso(mais(6 * 86400 + 80000));
    expect(sessao.estaVigente(mais(7 * 86400 - 1), PRAZOS)).toBe(true);
    expect(sessao.estaVigente(mais(7 * 86400), PRAZOS)).toBe(false);
  });

  it('calcula o TTL como o menor entre inatividade e o que falta', () => {
    const sessao = criar();
    expect(sessao.segundosRestantes(AGORA, PRAZOS)).toBe(86400);
    expect(sessao.segundosRestantes(mais(7 * 86400 - 100), PRAZOS)).toBe(100);
    expect(sessao.segundosRestantes(mais(8 * 86400), PRAZOS)).toBe(1);
  });

  it('renova o ultimo uso no maximo uma vez por minuto', () => {
    const sessao = criar();
    expect(sessao.precisaRenovar(mais(59))).toBe(false);
    expect(sessao.precisaRenovar(mais(60))).toBe(true);
    sessao.registrarUso(mais(60));
    expect(sessao.ultimoUsoEm).toEqual(mais(60));
  });

  it('guarda a organizacao ativa e reconstitui pelas props', () => {
    const sessao = criar();
    sessao.definirOrganizacaoAtiva('org1');
    const copia = Sessao.reconstituir(sessao.paraProps());
    expect(copia.organizacaoAtivaId).toBe('org1');
    expect(copia.id).toBe('s1');
    expect(copia.hashToken).toBe('h1');
    expect(copia.usuarioId).toBe('u1');
    expect(copia.segundoFatorVerificado).toBe(false);
    expect(copia.criadaEm).toEqual(AGORA);
    expect(copia.ip).toBe('127.0.0.1');
    expect(copia.agenteUsuario).toBe('jest');
  });
});
