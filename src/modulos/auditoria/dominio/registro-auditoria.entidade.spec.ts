import { describe, expect, it } from '@jest/globals';
import { RegistroAuditoria } from './registro-auditoria.entidade';

describe('RegistroAuditoria', () => {
  const ocorridoEm = new Date('2026-12-03T10:00:00Z');

  it('redige campos sensiveis dos dados', () => {
    const registro = RegistroAuditoria.criar('id-1', ocorridoEm, {
      acao: 'carteira.ajuste_manual',
      atorTipo: 'USUARIO',
      recursoTipo: 'carteira',
      dados: { valorCentavos: 500, senha: 'x', motivo: 'teste' },
    });
    expect(registro.conteudo.dados).toEqual({
      valorCentavos: 500,
      senha: '[REDIGIDO]',
      motivo: 'teste',
    });
    expect(registro.id).toBe('id-1');
    expect(registro.ocorridoEm).toBe(ocorridoEm);
  });

  it('usa objeto vazio quando nao ha dados', () => {
    const registro = RegistroAuditoria.criar('id-1', ocorridoEm, {
      acao: 'sessao.entrar',
      atorTipo: 'SISTEMA',
      recursoTipo: 'sessao',
    });
    expect(registro.conteudo.dados).toEqual({});
  });

  it('recusa acao fora do formato modulo.acao', () => {
    expect(() =>
      RegistroAuditoria.criar('id-1', ocorridoEm, {
        acao: 'AjusteManual',
        atorTipo: 'SISTEMA',
        recursoTipo: 'carteira',
      }),
    ).toThrow(/modulo/);
  });
});
