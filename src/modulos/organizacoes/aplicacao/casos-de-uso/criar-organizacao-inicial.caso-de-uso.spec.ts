import { describe, expect, it } from '@jest/globals';
import {
  AuditoriaFalsa,
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from '../../../../../test/falsos/identidade';
import { MembrosMemoria, OrganizacoesMemoria } from '../../../../../test/falsos/organizacoes';
import { Membro } from '../../dominio/membro.entidade';
import { CriarOrganizacaoInicialCasoDeUso } from './criar-organizacao-inicial.caso-de-uso';
import { ListarOrganizacoesDoUsuarioCasoDeUso } from './listar-organizacoes-do-usuario.caso-de-uso';

describe('núcleo de organizações', () => {
  it('cria a organização inicial ATIVA com o usuário como ADMIN e audita', async () => {
    const organizacoes = new OrganizacoesMemoria();
    const membros = new MembrosMemoria(organizacoes);
    const auditoria = new AuditoriaFalsa();
    const relogio = new RelogioFalso();
    const criar = new CriarOrganizacaoInicialCasoDeUso(
      organizacoes,
      membros,
      new TransacaoFalsa(),
      auditoria,
      new GeradorIdSequencial(),
      relogio,
    );

    const { organizacaoId } = await criar.executar({
      usuarioId: 'u1',
      nome: ' Maria Souza ',
      documentoTipo: 'CPF',
      documentoNumero: '52998224725',
      email: 'maria@exemplo.com.br',
    });

    expect([...organizacoes.itens.values()][0]?.paraProps()).toEqual({
      id: organizacaoId,
      nome: 'Maria Souza',
      documentoTipo: 'CPF',
      documentoNumero: '52998224725',
      emailContato: 'maria@exemplo.com.br',
      telefone: null,
      status: 'ATIVA',
      bloqueadaEm: null,
      bloqueioMotivo: null,
      criadaPorUsuarioId: 'u1',
      criadoEm: relogio.agora(),
      atualizadoEm: relogio.agora(),
    });
    expect([...membros.itens.values()][0]?.perfil).toBe('ADMIN');
    expect([...membros.itens.values()][0]?.paraProps()).toMatchObject({
      organizacaoId,
      usuarioId: 'u1',
      status: 'ATIVO',
      ultimoAcessoEm: null,
    });
    expect(auditoria.registros[0]).toMatchObject({
      acao: 'organizacao.criada',
      organizacaoId,
      atorId: 'u1',
    });

    const listar = new ListarOrganizacoesDoUsuarioCasoDeUso(membros);
    expect(await listar.executar({ usuarioId: 'u1' })).toEqual([
      { organizacaoId, nome: 'Maria Souza', perfil: 'ADMIN', status: 'ATIVA' },
    ]);
    expect([...organizacoes.itens.values()][0]?.status).toBe('ATIVA');
  });

  it('reconstitui membro desativado', () => {
    const agora = new Date();
    const membro = Membro.reconstituir({
      id: 'm',
      organizacaoId: 'o',
      usuarioId: 'u',
      perfil: 'OPERADOR',
      status: 'DESATIVADO',
      ultimoAcessoEm: agora,
      criadoEm: agora,
      atualizadoEm: agora,
    });
    expect(membro.id).toBe('m');
    expect(membro.paraProps().status).toBe('DESATIVADO');
  });
});
