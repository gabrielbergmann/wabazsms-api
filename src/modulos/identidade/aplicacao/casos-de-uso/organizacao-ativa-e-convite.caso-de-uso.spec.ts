import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { AceitarConviteNaSessaoCasoDeUso } from './aceitar-convite-na-sessao.caso-de-uso';
import { BuscarUsuarioPorEmailCasoDeUso } from './buscar-usuario-por-email.caso-de-uso';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';
import { ListarUsuariosPorPerfilPlataformaCasoDeUso } from './listar-usuarios-por-perfil-plataforma.caso-de-uso';
import { TrocarOrganizacaoAtivaCasoDeUso } from './trocar-organizacao-ativa.caso-de-uso';

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('organização ativa, convite e consultas da spec 003', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
  });

  const sessaoDe = async (usuarioId: string) =>
    kit.modulo.get(CriarSessaoCasoDeUso).executar({
      usuarioId,
      segundoFatorVerificado: false,
      organizacaoAtivaId: 'org-a',
      ip: '203.0.113.10',
      agenteUsuario: 'jest',
    });

  it('troca a organização ativa só para membro ativo e registra o acesso (RF07)', async () => {
    const usuario = semearUsuario(falsos);
    falsos.organizacoes.porUsuario.set(usuario.id, [
      { id: 'org-a', nome: 'A', perfil: 'ADMIN', status: 'ATIVA' },
      { id: 'org-b', nome: 'B', perfil: 'OPERADOR', status: 'ATIVA' },
    ]);
    const { token, sessao } = await sessaoDe(usuario.id);
    const trocar = kit.modulo.get(TrocarOrganizacaoAtivaCasoDeUso);

    await trocar.executar({ usuarioId: usuario.id, sessaoId: sessao.id, organizacaoId: 'org-b' });
    const gravada = await falsos.sessoes.buscarPorHash(falsos.geradorToken.hash(token));
    expect(gravada?.organizacaoAtivaId).toBe('org-b');
    expect(falsos.organizacoes.acessosRegistrados).toEqual([
      { usuarioId: usuario.id, organizacaoId: 'org-b' },
    ]);

    expect(
      await codigoDoErro(
        trocar.executar({ usuarioId: usuario.id, sessaoId: sessao.id, organizacaoId: 'org-x' }),
      ),
    ).toBe('ORGANIZACAO_NAO_ENCONTRADA');
  });

  it('aceita o convite com a conta e torna a organização do convite a ativa (RF22)', async () => {
    const usuario = semearUsuario(falsos);
    const { token, sessao } = await sessaoDe(usuario.id);
    await kit.modulo.get(AceitarConviteNaSessaoCasoDeUso).executar({
      token: 'convite|org-convite|maria@exemplo.com.br',
      usuarioId: usuario.id,
      sessaoId: sessao.id,
      ip: '203.0.113.10',
      rastreio: 'r1',
    });
    expect(falsos.convites.aceites[0]).toMatchObject({ usuarioId: usuario.id, rastreio: 'r1' });
    const gravada = await falsos.sessoes.buscarPorHash(falsos.geradorToken.hash(token));
    expect(gravada?.organizacaoAtivaId).toBe('org-convite');
  });

  it('busca usuário por e-mail e lista ativos por perfil da plataforma', async () => {
    const usuario = semearUsuario(falsos, { email: 'ana@exemplo.com.br' });
    const buscar = kit.modulo.get(BuscarUsuarioPorEmailCasoDeUso);
    expect(await buscar.executar({ email: ' ANA@exemplo.com.br ' })).toMatchObject({
      id: usuario.id,
      status: 'ATIVO',
      emailConfirmado: true,
    });
    expect(await buscar.executar({ email: 'nada@exemplo.com.br' })).toBeNull();

    usuario.definirPerfilPlataforma('SUPER_ADMIN', falsos.relogio.agora());
    const bloqueado = semearUsuario(falsos, { email: 'b@exemplo.com.br', bloqueado: true });
    bloqueado.definirPerfilPlataforma('SUPER_ADMIN', falsos.relogio.agora());
    const listar = kit.modulo.get(ListarUsuariosPorPerfilPlataformaCasoDeUso);
    expect(await listar.executar({ perfil: 'SUPER_ADMIN' })).toEqual([usuario.id]);
    expect(await listar.executar({ perfil: 'SUPORTE' })).toEqual([]);
  });
});
