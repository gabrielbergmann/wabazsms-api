import { describe, expect, it } from '@jest/globals';
import { verificarUltimoAdmin } from './politica-ultimo-admin';

const codigo = (acao: () => void): string | null => {
  try {
    acao();
    return null;
  } catch (erro) {
    return erro instanceof Error && 'codigo' in erro ? String(erro.codigo) : 'outro';
  }
};

describe('regra do último Admin (RF14)', () => {
  it('recusa rebaixar, desativar ou remover o único Admin ativo, inclusive a si mesmo', () => {
    for (const acao of [
      { tipo: 'ALTERAR_PERFIL', novoPerfil: 'OPERADOR' },
      { tipo: 'DESATIVAR' },
      { tipo: 'REMOVER' },
    ] as const) {
      expect(
        codigo(() => {
          verificarUltimoAdmin(['m1'], 'm1', acao);
        }),
      ).toBe('ORGANIZACAO_SEM_ADMIN_ATIVO');
    }
  });

  it('permite com outro Admin ativo', () => {
    expect(
      codigo(() => {
        verificarUltimoAdmin(['m1', 'm2'], 'm1', { tipo: 'REMOVER' });
      }),
    ).toBeNull();
  });

  it('não se aplica a quem não é Admin ativo nem a manter o perfil Admin', () => {
    expect(
      codigo(() => {
        verificarUltimoAdmin(['m1'], 'm9', { tipo: 'DESATIVAR' });
      }),
    ).toBeNull();
    expect(
      codigo(() => {
        verificarUltimoAdmin(['m1'], 'm1', { tipo: 'ALTERAR_PERFIL', novoPerfil: 'ADMIN' });
      }),
    ).toBeNull();
  });
});
