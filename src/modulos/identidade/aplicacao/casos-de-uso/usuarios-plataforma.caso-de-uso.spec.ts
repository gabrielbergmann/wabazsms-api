import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ativarDoisFatores,
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { BloquearUsuarioCasoDeUso } from './bloquear-usuario.caso-de-uso';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';
import { DesbloquearUsuarioCasoDeUso } from './desbloquear-usuario.caso-de-uso';
import { ListarUsuariosPlataformaCasoDeUso } from './listar-usuarios-plataforma.caso-de-uso';
import { ObterUsuarioPlataformaCasoDeUso } from './obter-usuario-plataforma.caso-de-uso';

async function erroDe(promessa: Promise<unknown>): Promise<ErroDominio> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro;
    throw erro;
  }
  throw new Error('deveria lançar');
}

const MOTIVO = 'Uso abusivo confirmado pelo suporte';

describe('usuários pela plataforma (spec 010)', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let bloquear: BloquearUsuarioCasoDeUso;
  let desbloquear: DesbloquearUsuarioCasoDeUso;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    bloquear = kit.modulo.get(BloquearUsuarioCasoDeUso);
    desbloquear = kit.modulo.get(DesbloquearUsuarioCasoDeUso);
  });

  it('lista com filtro e paginação, com 2FA e sem hash de senha', async () => {
    const ana = semearUsuario(falsos, { nome: 'Ana Lima', email: 'ana@exemplo.com.br' });
    semearUsuario(falsos, { nome: 'Bruno Reis', email: 'bruno@exemplo.com.br', bloqueado: true });
    await ativarDoisFatores(kit, ana.id);

    const listar = kit.modulo.get(ListarUsuariosPlataformaCasoDeUso);
    const todos = await listar.executar({ pagina: 1, tamanho: 20 });
    expect(todos.total).toBe(2);
    const filtrado = await listar.executar({ busca: 'ANA', pagina: 1, tamanho: 20 });
    expect(filtrado.itens).toHaveLength(1);
    expect(filtrado.itens[0]).toMatchObject({ id: ana.id, doisFatoresAtivo: true });
    expect(JSON.stringify(filtrado.itens[0])).not.toContain('hash:');
    const bloqueados = await listar.executar({ status: 'BLOQUEADO', pagina: 1, tamanho: 20 });
    expect(bloqueados.itens.map((u) => u.nome)).toEqual(['Bruno Reis']);
  });

  it('obtém um usuário ou responde IDENTIDADE_USUARIO_NAO_ENCONTRADO', async () => {
    const usuario = semearUsuario(falsos);
    const obter = kit.modulo.get(ObterUsuarioPlataformaCasoDeUso);
    await expect(obter.executar({ usuarioId: usuario.id })).resolves.toMatchObject({
      id: usuario.id,
      doisFatoresAtivo: false,
      status: 'ATIVO',
      bloqueadoEm: null,
    });
    expect((await erroDe(obter.executar({ usuarioId: 'nao-existe' }))).codigo).toBe(
      'IDENTIDADE_USUARIO_NAO_ENCONTRADO',
    );
  });

  it('bloqueia com motivo, audita e encerra as sessões; repetir não muda nada', async () => {
    const autor = semearUsuario(falsos, { email: 'sa@wabaz.com', perfilPlataforma: 'SUPER_ADMIN' });
    const alvo = semearUsuario(falsos, { email: 'alvo@exemplo.com.br' });
    await kit.modulo.get(CriarSessaoCasoDeUso).executar({
      usuarioId: alvo.id,
      segundoFatorVerificado: false,
      organizacaoAtivaId: null,
      ip: '203.0.113.10',
      agenteUsuario: 'jest',
    });
    expect(falsos.sessoes.porHash.size).toBe(1);

    const entrada = { usuarioId: alvo.id, motivo: MOTIVO, autorUsuarioId: autor.id, ip: '1.1.1.1' };
    await bloquear.executar(entrada);
    await bloquear.executar(entrada);

    const salvo = falsos.usuarios.porId.get(alvo.id);
    expect(salvo?.status).toBe('BLOQUEADO');
    expect(salvo?.bloqueioMotivo).toBe(MOTIVO);
    expect(falsos.sessoes.porHash.size).toBe(0);
    const auditorias = falsos.auditoria.registros.filter(
      (r) => r.acao === 'plataforma.usuario_bloqueado',
    );
    expect(auditorias).toHaveLength(1);
    expect(auditorias[0]).toMatchObject({
      atorId: autor.id,
      recursoId: alvo.id,
      ip: '1.1.1.1',
      dados: { motivo: MOTIVO },
    });

    await desbloquear.executar({ ...entrada, rastreio: 'r-1' });
    await desbloquear.executar(entrada);
    expect(falsos.usuarios.porId.get(alvo.id)?.status).toBe('ATIVO');
    expect(
      falsos.auditoria.acoes().filter((a) => a === 'plataforma.usuario_desbloqueado'),
    ).toHaveLength(1);
  });

  it('protege o próprio autor e quem tem perfil de plataforma (RF18)', async () => {
    const autor = semearUsuario(falsos, { email: 'sa@wabaz.com', perfilPlataforma: 'SUPER_ADMIN' });
    const suporte = semearUsuario(falsos, { email: 'su@wabaz.com', perfilPlataforma: 'SUPORTE' });
    const proprio = await erroDe(
      bloquear.executar({ usuarioId: autor.id, motivo: MOTIVO, autorUsuarioId: autor.id }),
    );
    expect(proprio.codigo).toBe('PLATAFORMA_USUARIO_PROTEGIDO');
    const outro = await erroDe(
      bloquear.executar({ usuarioId: suporte.id, motivo: MOTIVO, autorUsuarioId: autor.id }),
    );
    expect(outro.codigo).toBe('PLATAFORMA_USUARIO_PROTEGIDO');
    expect(falsos.usuarios.porId.get(suporte.id)?.status).toBe('ATIVO');
  });

  it('usuário inexistente: IDENTIDADE_USUARIO_NAO_ENCONTRADO', async () => {
    const entrada = { usuarioId: 'nao-existe', motivo: MOTIVO, autorUsuarioId: 'autor' };
    expect((await erroDe(bloquear.executar(entrada))).codigo).toBe(
      'IDENTIDADE_USUARIO_NAO_ENCONTRADO',
    );
    expect((await erroDe(desbloquear.executar(entrada))).codigo).toBe(
      'IDENTIDADE_USUARIO_NAO_ENCONTRADO',
    );
  });
});
