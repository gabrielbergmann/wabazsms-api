import { describe, expect, it } from '@jest/globals';
import type { RegistroAuditoria } from '../dominio/registro-auditoria.entidade';
import type {
  AuditoriaRepositorio,
  FiltroAuditoria,
  RegistroAuditoriaLido,
} from './auditoria.repositorio';
import { ListarAuditoriaCasoDeUso } from './listar-auditoria.caso-de-uso';
import { RegistrarAuditoriaCasoDeUso } from './registrar-auditoria.caso-de-uso';

class AuditoriaRepositorioMemoria implements AuditoriaRepositorio {
  readonly registros: RegistroAuditoria[] = [];
  ultimoFiltro: FiltroAuditoria | null = null;

  inserir(registro: RegistroAuditoria): Promise<void> {
    this.registros.push(registro);
    return Promise.resolve();
  }

  listar(filtro: FiltroAuditoria): Promise<{ itens: RegistroAuditoriaLido[]; total: number }> {
    this.ultimoFiltro = filtro;
    const itens = this.registros.map((registro) => ({
      id: registro.id,
      ocorridoEm: registro.ocorridoEm,
      acao: registro.conteudo.acao,
      atorTipo: registro.conteudo.atorTipo,
      atorId: registro.conteudo.atorId ?? null,
      organizacaoId: registro.conteudo.organizacaoId ?? null,
      recursoTipo: registro.conteudo.recursoTipo,
      recursoId: registro.conteudo.recursoId ?? null,
      ip: registro.conteudo.ip ?? null,
      rastreio: registro.conteudo.rastreio ?? null,
      dados: registro.conteudo.dados,
    }));
    return Promise.resolve({ itens, total: itens.length });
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

describe('ListarAuditoriaCasoDeUso (spec 010, RF24)', () => {
  it('repassa os filtros ao repositório e devolve a página', async () => {
    const repositorio = new AuditoriaRepositorioMemoria();
    const registrar = new RegistrarAuditoriaCasoDeUso(
      repositorio,
      { gerar: () => '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e63' },
      { agora: () => new Date('2026-12-03T12:00:00Z') },
    );
    await registrar.executar({
      acao: 'plataforma.usuario_bloqueado',
      atorTipo: 'USUARIO',
      recursoTipo: 'usuario',
    });
    const filtro = {
      acao: 'plataforma.usuario_bloqueado',
      inicio: new Date('2026-12-01T00:00:00Z'),
      pagina: 1,
      tamanho: 20,
    };

    const pagina = await new ListarAuditoriaCasoDeUso(repositorio).executar(filtro);

    expect(repositorio.ultimoFiltro).toEqual(filtro);
    expect(pagina).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });
    expect(pagina.itens[0]).toMatchObject({ acao: 'plataforma.usuario_bloqueado', atorId: null });
  });
});
