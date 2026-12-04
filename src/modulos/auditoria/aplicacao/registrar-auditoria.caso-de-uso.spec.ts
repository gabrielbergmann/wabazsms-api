import { describe, expect, it } from '@jest/globals';
import type { RegistroAuditoria } from '../dominio/registro-auditoria.entidade';
import type { AuditoriaRepositorio } from './auditoria.repositorio';
import { RegistrarAuditoriaCasoDeUso } from './registrar-auditoria.caso-de-uso';

class AuditoriaRepositorioMemoria implements AuditoriaRepositorio {
  readonly registros: RegistroAuditoria[] = [];

  inserir(registro: RegistroAuditoria): Promise<void> {
    this.registros.push(registro);
    return Promise.resolve();
  }
}

describe('RegistrarAuditoriaCasoDeUso', () => {
  it('grava o registro com id e hora das portas', async () => {
    const repositorio = new AuditoriaRepositorioMemoria();
    const agora = new Date('2026-12-03T12:00:00Z');
    const casoDeUso = new RegistrarAuditoriaCasoDeUso(
      repositorio,
      { gerar: () => '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61' },
      { agora: () => agora },
    );

    await casoDeUso.executar({
      acao: 'carteira.ajuste_manual',
      atorTipo: 'USUARIO',
      atorId: '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e62',
      recursoTipo: 'carteira',
      dados: { token: 'segredo' },
    });

    expect(repositorio.registros).toHaveLength(1);
    const [registro] = repositorio.registros;
    expect(registro?.id).toBe('0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61');
    expect(registro?.ocorridoEm).toBe(agora);
    expect(registro?.conteudo.dados).toEqual({ token: '[REDIGIDO]' });
  });
});
