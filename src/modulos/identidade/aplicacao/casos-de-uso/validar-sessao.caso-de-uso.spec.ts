import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { BuscarUsuariosPorIdsCasoDeUso } from './buscar-usuarios-por-ids.caso-de-uso';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';
import { DefinirOrganizacaoAtivaDaSessaoCasoDeUso } from './definir-organizacao-ativa-da-sessao.caso-de-uso';
import { DefinirPerfilPlataformaCasoDeUso } from './definir-perfil-plataforma.caso-de-uso';
import { EncerrarOutrasSessoesCasoDeUso } from './encerrar-outras-sessoes.caso-de-uso';
import { EncerrarSessaoCasoDeUso } from './encerrar-sessao.caso-de-uso';
import { ListarSessoesCasoDeUso } from './listar-sessoes.caso-de-uso';
import { ObterSessaoAtualCasoDeUso } from './obter-sessao-atual.caso-de-uso';
import { SairCasoDeUso } from './sair.caso-de-uso';
import { ValidarSessaoCasoDeUso } from './validar-sessao.caso-de-uso';

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('sessões', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let criarSessao: CriarSessaoCasoDeUso;
  let validar: ValidarSessaoCasoDeUso;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    criarSessao = kit.modulo.get(CriarSessaoCasoDeUso);
    validar = kit.modulo.get(ValidarSessaoCasoDeUso);
  });

  const nova = (usuarioId: string, organizacaoAtivaId: string | null = null) =>
    criarSessao.executar({
      usuarioId,
      segundoFatorVerificado: false,
      organizacaoAtivaId,
      ip: '203.0.113.10',
      agenteUsuario: 'jest',
    });

  it('cria com token opaco, guarda só o hash e TTL de 24 h', async () => {
    const usuario = semearUsuario(falsos);
    const { token, sessao } = await nova(usuario.id);
    expect(falsos.sessoes.porHash.get(falsos.geradorToken.hash(token))?.segundos).toBe(86400);
    expect(sessao.expiraEm.getTime() - sessao.criadaEm.getTime()).toBe(7 * 86400 * 1000);
    expect(JSON.stringify(sessao.paraProps())).not.toContain(token);
  });

  it('valida, adota a organização preferida (RF25) e renova no máximo 1 vez por minuto', async () => {
    const usuario = semearUsuario(falsos);
    await falsos.organizacoes.criar({
      usuarioId: usuario.id,
      nome: 'Maria',
      documentoTipo: 'CPF',
      documentoNumero: '52998224725',
      email: usuario.email,
    });
    const { token } = await nova(usuario.id);

    const validada = await validar.executar({ token, tipo: 'APP' });
    expect(validada.usuario.id).toBe(usuario.id);
    expect(validada.doisFatoresAtivo).toBe(false);
    expect(validada.sessao.organizacaoAtivaId).toBe('org-1');
    const hash = falsos.geradorToken.hash(token);
    expect(falsos.sessoes.porHash.get(hash)?.sessao.organizacaoAtivaId).toBe('org-1');

    falsos.relogio.avancar(30);
    await validar.executar({ token, tipo: 'APP' });
    expect(falsos.sessoes.porHash.get(hash)?.sessao.ultimoUsoEm).not.toEqual(
      falsos.relogio.agora(),
    );
    falsos.relogio.avancar(31);
    await validar.executar({ token, tipo: 'APP' });
    expect(falsos.sessoes.porHash.get(hash)?.sessao.ultimoUsoEm).toEqual(falsos.relogio.agora());
  });

  it('recusa token desconhecido e apaga sessão vencida por inatividade', async () => {
    const usuario = semearUsuario(falsos);
    expect(await codigoDoErro(validar.executar({ token: 'nada', tipo: 'APP' }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
    const { token } = await nova(usuario.id);
    falsos.relogio.avancar(86400);
    expect(await codigoDoErro(validar.executar({ token, tipo: 'APP' }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
    expect(falsos.sessoes.porHash.size).toBe(0);
  });

  it('só aceita o tipo de sessão esperado pela rota (RF06 da spec 012)', async () => {
    const usuario = semearUsuario(falsos);
    const doApp = await nova(usuario.id, 'org-1');
    const daExtensao = await criarSessao.executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: true,
      organizacaoAtivaId: 'org-1',
      extensaoId: 'abcdefghijklmnopabcdefghijklmnop',
      ip: '203.0.113.10',
      agenteUsuario: 'jest',
    });
    expect(doApp.sessao).toMatchObject({ tipo: 'APP', extensaoId: null });
    expect(daExtensao.sessao.tipo).toBe('EXTENSAO');

    const aceita = async (token: string, tipo: 'APP' | 'EXTENSAO') =>
      (await validar.executar({ token, tipo })).sessao.tipo;
    expect(await aceita(doApp.token, 'APP')).toBe('APP');
    expect(await aceita(daExtensao.token, 'EXTENSAO')).toBe('EXTENSAO');
    expect(await codigoDoErro(aceita(doApp.token, 'EXTENSAO'))).toBe('IDENTIDADE_NAO_AUTENTICADO');
    expect(await codigoDoErro(aceita(daExtensao.token, 'APP'))).toBe('IDENTIDADE_NAO_AUTENTICADO');
    // Recusar pelo tipo não encerra nenhuma das duas.
    expect(falsos.sessoes.doUsuario(usuario.id)).toHaveLength(2);
  });

  it('a sessão da extensão vence com 24 h sem uso e com 7 dias de vida (RF07 da spec 012)', async () => {
    const usuario = semearUsuario(falsos);
    const abrir = () =>
      criarSessao.executar({
        usuarioId: usuario.id,
        segundoFatorVerificado: false,
        organizacaoAtivaId: 'org-1',
        extensaoId: 'abcdefghijklmnopabcdefghijklmnop',
        ip: '203.0.113.10',
        agenteUsuario: 'jest',
      });
    const parada = await abrir();
    falsos.relogio.avancar(86401);
    expect(await codigoDoErro(validar.executar({ token: parada.token, tipo: 'EXTENSAO' }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );

    const emUso = await abrir();
    for (let horas = 0; horas < 7 * 24 - 12; horas += 12) {
      falsos.relogio.avancar(12 * 3600);
      await validar.executar({ token: emUso.token, tipo: 'EXTENSAO' });
    }
    falsos.relogio.avancar(12 * 3600 + 1);
    expect(await codigoDoErro(validar.executar({ token: emUso.token, tipo: 'EXTENSAO' }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
  });

  it('usuário bloqueado ou apagado perde todas as sessões', async () => {
    const usuario = semearUsuario(falsos);
    const { token } = await nova(usuario.id);
    await nova(usuario.id);
    semearUsuario(falsos, { id: usuario.id, bloqueado: true });
    expect(await codigoDoErro(validar.executar({ token, tipo: 'APP' }))).toBe(
      'IDENTIDADE_USUARIO_BLOQUEADO',
    );
    expect(falsos.sessoes.doUsuario(usuario.id)).toHaveLength(0);

    const outro = semearUsuario(falsos, { email: 'outro@x.com' });
    const segunda = await nova(outro.id);
    falsos.usuarios.porId.delete(outro.id);
    expect(await codigoDoErro(validar.executar({ token: segunda.token, tipo: 'APP' }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
  });

  it('monta a SessaoAtual com usuário, organizações e organização ativa', async () => {
    const usuario = semearUsuario(falsos);
    await falsos.organizacoes.criar({
      usuarioId: usuario.id,
      nome: 'Maria',
      documentoTipo: 'CPF',
      documentoNumero: '52998224725',
      email: usuario.email,
    });
    await falsos.identidades.inserir({
      id: 'i1',
      usuarioId: usuario.id,
      provedor: 'GOOGLE',
      sujeito: 'sub',
      emailNoVinculo: usuario.email,
      criadoEm: falsos.relogio.agora(),
    });
    const { token, sessao } = await nova(usuario.id, 'org-que-saiu');
    const obter = kit.modulo.get(ObterSessaoAtualCasoDeUso);

    const atual = await obter.executar({ tokenSessao: token });
    expect(atual).toEqual({
      usuario: {
        id: usuario.id,
        nome: 'Maria Souza',
        email: 'maria@exemplo.com.br',
        emailConfirmado: true,
        cadastroCompleto: true,
        doisFatoresAtivo: false,
        perfilPlataforma: null,
        temSenha: true,
        googleVinculado: true,
        permissoesPlataforma: [],
      },
      organizacoes: [{ id: 'org-1', nome: 'Maria', perfil: 'ADMIN', status: 'ATIVA' }],
      // Admin sem 2FA: só as permissões sem exigência de segundo fator (RF06 da spec 003).
      organizacaoAtiva: {
        id: 'org-1',
        nome: 'Maria',
        perfil: 'ADMIN',
        permissoes: [
          'organizacao:ler',
          'pedidos:criar',
          'pedidos:ler',
          'carteira:ler-saldo',
          'carteira:recarregar',
          'carteira:ler-extrato',
          'landings:gerenciar',
          'meta:ler',
        ],
        exigeSegundoFator: true,
      },
      sessao: { id: sessao.id, expiraEm: sessao.expiraEm },
    });
    expect(await codigoDoErro(obter.executar({ tokenSessao: 'nada' }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
    falsos.usuarios.porId.delete(usuario.id);
    expect(await codigoDoErro(obter.executar({ tokenSessao: token }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
  });

  it('sem organização a SessaoAtual traz organizacaoAtiva nula', async () => {
    const usuario = semearUsuario(falsos, { documento: null });
    const { token } = await nova(usuario.id);
    const atual = await kit.modulo.get(ObterSessaoAtualCasoDeUso).executar({ tokenSessao: token });
    expect(atual.organizacaoAtiva).toBeNull();
    expect(atual.usuario.cadastroCompleto).toBe(false);
  });

  it('lista as vigentes marcando a atual, encerra uma, as outras e sai', async () => {
    const usuario = semearUsuario(falsos);
    const primeira = await nova(usuario.id);
    falsos.relogio.avancar(10);
    const segunda = await nova(usuario.id);
    falsos.relogio.avancar(10);
    const terceira = await nova(usuario.id);

    const lista = await kit.modulo
      .get(ListarSessoesCasoDeUso)
      .executar({ usuarioId: usuario.id, sessaoIdAtual: segunda.sessao.id });
    expect(lista.map((item) => item.id)).toEqual([
      terceira.sessao.id,
      segunda.sessao.id,
      primeira.sessao.id,
    ]);
    expect(lista.map((item) => item.atual)).toEqual([false, true, false]);

    const encerrar = kit.modulo.get(EncerrarSessaoCasoDeUso);
    await encerrar.executar({ usuarioId: usuario.id, sessaoId: primeira.sessao.id });
    const intruso = semearUsuario(falsos, { email: 'intruso@x.com' });
    expect(
      await codigoDoErro(encerrar.executar({ usuarioId: intruso.id, sessaoId: segunda.sessao.id })),
    ).toBe('IDENTIDADE_SESSAO_NAO_ENCONTRADA');

    const encerradas = await kit.modulo
      .get(EncerrarOutrasSessoesCasoDeUso)
      .executar({ usuarioId: usuario.id, sessaoIdAtual: segunda.sessao.id });
    expect(encerradas).toBe(1);
    expect(falsos.sessoes.doUsuario(usuario.id).map((sessao) => sessao.id)).toEqual([
      segunda.sessao.id,
    ]);

    const sair = kit.modulo.get(SairCasoDeUso);
    await sair.executar({ tokenSessao: segunda.token });
    await sair.executar({ tokenSessao: 'ja-saiu' });
    expect(falsos.sessoes.doUsuario(usuario.id)).toHaveLength(0);
  });

  it('define a organização ativa só numa sessão do próprio usuário', async () => {
    const usuario = semearUsuario(falsos);
    const { sessao, token } = await nova(usuario.id);
    const definir = kit.modulo.get(DefinirOrganizacaoAtivaDaSessaoCasoDeUso);
    await definir.executar({ usuarioId: usuario.id, sessaoId: sessao.id, organizacaoId: 'org-x' });
    expect(
      falsos.sessoes.porHash.get(falsos.geradorToken.hash(token))?.sessao.organizacaoAtivaId,
    ).toBe('org-x');
    expect(
      await codigoDoErro(
        definir.executar({ usuarioId: 'outro', sessaoId: sessao.id, organizacaoId: 'org-x' }),
      ),
    ).toBe('IDENTIDADE_NAO_AUTENTICADO');
  });

  it('busca usuários por ids sem repetir', async () => {
    const buscar = kit.modulo.get(BuscarUsuariosPorIdsCasoDeUso);
    const usuario = semearUsuario(falsos);
    expect(await buscar.executar({ ids: [] })).toEqual([]);
    expect(await buscar.executar({ ids: [usuario.id, usuario.id, 'nenhum'] })).toEqual([
      {
        id: usuario.id,
        nome: 'Maria Souza',
        email: 'maria@exemplo.com.br',
        status: 'ATIVO',
        perfilPlataforma: null,
        emailConfirmado: true,
      },
    ]);
  });

  it('define o perfil de plataforma por comando, audita e encerra as sessões', async () => {
    const definir = kit.modulo.get(DefinirPerfilPlataformaCasoDeUso);
    const usuario = semearUsuario(falsos);
    await nova(usuario.id);
    expect(
      await definir.executar({ email: ' MARIA@exemplo.com.br ', perfil: 'SUPER_ADMIN' }),
    ).toEqual({ usuarioId: usuario.id });
    expect(usuario.perfilPlataforma).toBe('SUPER_ADMIN');
    expect(falsos.sessoes.doUsuario(usuario.id)).toHaveLength(0);
    expect(falsos.auditoria.registros.at(-1)).toMatchObject({
      acao: 'usuario.perfil_plataforma_definido',
      atorTipo: 'SISTEMA',
      dados: { origem: 'COMANDO', anterior: null, novo: 'SUPER_ADMIN' },
    });
    await definir.executar({ email: 'maria@exemplo.com.br', perfil: null });
    expect(usuario.perfilPlataforma).toBeNull();
    expect(await codigoDoErro(definir.executar({ email: 'x@y.com', perfil: 'SUPORTE' }))).toBe(
      'IDENTIDADE_USUARIO_NAO_ENCONTRADO',
    );
  });
});
