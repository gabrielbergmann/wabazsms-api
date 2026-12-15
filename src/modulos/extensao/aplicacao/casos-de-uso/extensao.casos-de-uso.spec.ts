import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  abrirSessaoApp,
  desafioPkce,
  ESTADO_EXTENSAO,
  ID_EXTENSAO,
  type KitExtensao,
  montarExtensao,
  OUTRA_EXTENSAO,
  VERIFICADOR_EXTENSAO,
} from '../../../../../test/falsos/extensao';
import {
  criarKitIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import type { ConectarExtensaoEntrada } from './conectar-extensao.caso-de-uso';

async function erroDe(promessa: Promise<unknown>): Promise<ErroDominio> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('casos de uso da extensão (spec 012)', () => {
  let identidade: KitIdentidade;
  let kit: KitExtensao;
  let usuarioId: string;
  let sessaoId: string;

  beforeEach(async () => {
    identidade = await criarKitIdentidade();
    kit = montarExtensao(identidade);
    const { falsos } = identidade;
    usuarioId = semearUsuario(falsos).id;
    sessaoId = await abrirSessaoApp(identidade, usuarioId, 'org-1');
  });

  const autorizar = (extensaoId = ID_EXTENSAO, usando = kit) =>
    usando.autorizar.executar({
      extensaoId,
      desafio: desafioPkce(VERIFICADOR_EXTENSAO),
      estado: ESTADO_EXTENSAO,
      usuarioId,
      sessaoId,
      organizacaoId: 'org-1',
      doisFatoresAtivo: true,
      segundoFatorVerificado: true,
    });

  async function novoCodigo(): Promise<string> {
    const { enderecoRetorno } = await autorizar();
    return new URL(enderecoRetorno).searchParams.get('codigo') ?? '';
  }

  const conectar = (codigo: string, mudancas: Partial<ConectarExtensaoEntrada> = {}) =>
    kit.conectar.executar({
      extensaoId: ID_EXTENSAO,
      codigo,
      verificador: VERIFICADOR_EXTENSAO,
      ip: '203.0.113.9',
      agenteUsuario: 'Chrome',
      rastreio: 'r-1',
      ...mudancas,
    });

  const sessoesExtensao = () =>
    identidade.falsos.sessoes.doUsuario(usuarioId).filter((sessao) => sessao.tipo === 'EXTENSAO');

  it('RF01: devolve o endereço da extensão com código e estado e guarda só o hash', async () => {
    const { enderecoRetorno, expiraEm } = await autorizar();
    const url = new URL(enderecoRetorno);
    expect(url.origin + url.pathname).toBe(`https://${ID_EXTENSAO}.chromiumapp.org/conectar`);
    expect(url.searchParams.get('estado')).toBe(ESTADO_EXTENSAO);
    const codigo = url.searchParams.get('codigo') ?? '';
    expect(Buffer.from(codigo, 'base64url')).toHaveLength(32);
    expect(expiraEm.getTime() - identidade.falsos.relogio.agora().getTime()).toBe(60_000);

    expect([...kit.autorizacoes.porHash.keys()]).toEqual([kit.segredos.hash(codigo)]);
    const guardado = JSON.stringify([...kit.autorizacoes.porHash.values()]);
    expect(guardado).not.toContain(codigo);
    expect(guardado).not.toContain(ESTADO_EXTENSAO);
  });

  it('RF02: recusa extensão fora da lista, e qualquer uma com a lista vazia', async () => {
    const recusa = await erroDe(autorizar('a'.repeat(32)));
    expect(recusa).toMatchObject({ codigo: 'EXTENSAO_NAO_RECONHECIDA', tipo: 'PROIBIDO' });
    const desligado = montarExtensao(identidade, { idsAceitos: [] });
    expect((await erroDe(autorizar(ID_EXTENSAO, desligado))).codigo).toBe(
      'EXTENSAO_NAO_RECONHECIDA',
    );
    expect(kit.autorizacoes.porHash.size + desligado.autorizacoes.porHash.size).toBe(0);
  });

  it('RF03 e RF15: troca o código por uma sessão EXTENSAO na organização autorizada', async () => {
    const conectada = await conectar(await novoCodigo());
    expect(conectada).toMatchObject({
      nomeUsuario: 'Maria Souza',
      nomeOrganizacao: 'Loja Exemplo',
    });
    const [sessao] = sessoesExtensao();
    expect(sessao).toMatchObject({
      hashToken: identidade.falsos.geradorToken.hash(conectada.token),
      extensaoId: ID_EXTENSAO,
      organizacaoAtivaId: 'org-1',
      segundoFatorVerificado: true,
      expiraEm: conectada.expiraEm,
    });
    expect(identidade.falsos.auditoria.registros).toEqual([
      {
        acao: 'extensao.conectada',
        atorTipo: 'USUARIO',
        atorId: usuarioId,
        organizacaoId: 'org-1',
        recursoTipo: 'sessao',
        recursoId: sessao?.id,
        ip: '203.0.113.9',
        rastreio: 'r-1',
        dados: { extensaoId: ID_EXTENSAO },
      },
    ]);
    expect(JSON.stringify(identidade.falsos.auditoria.registros)).not.toContain(conectada.token);
  });

  it('RF04: todas as recusas têm o mesmo erro e inutilizam o código', async () => {
    const usado = await novoCodigo();
    await conectar(usado);
    const vencido = await novoCodigo();
    identidade.falsos.relogio.avancar(61);
    const verificadorErrado = await novoCodigo();
    const extensaoErrada = await novoCodigo();

    const recusas = [
      await erroDe(conectar('x'.repeat(43))),
      await erroDe(conectar(usado)),
      await erroDe(conectar(vencido)),
      await erroDe(conectar(verificadorErrado, { verificador: 'v'.repeat(43) })),
      await erroDe(conectar(verificadorErrado)),
      await erroDe(conectar(extensaoErrada, { extensaoId: OUTRA_EXTENSAO })),
      await erroDe(conectar(extensaoErrada)),
    ];
    expect(new Set(recusas.map((recusa) => recusa.codigo))).toEqual(
      new Set(['EXTENSAO_AUTORIZACAO_INVALIDA']),
    );
    expect(new Set(recusas.map((recusa) => recusa.mensagemUsuario)).size).toBe(1);
    expect(sessoesExtensao()).toHaveLength(1);
  });

  it('RF02 e RF04: extensão retirada da lista depois de autorizada não conecta', async () => {
    const codigo = await novoCodigo();
    kit.opcoes.idsAceitos = [OUTRA_EXTENSAO];
    expect((await erroDe(conectar(codigo))).codigo).toBe('EXTENSAO_AUTORIZACAO_INVALIDA');
  });

  it('RF05: sem permissão, com usuário bloqueado ou apagado não há token', async () => {
    const semPermissao = await novoCodigo();
    kit.organizacoes.podeLer = false;
    expect((await erroDe(conectar(semPermissao))).contexto).toEqual({ motivo: 'SEM_PERMISSAO' });
    kit.organizacoes.podeLer = true;

    const bloqueado = await novoCodigo();
    semearUsuario(identidade.falsos, { id: usuarioId, bloqueado: true });
    expect((await erroDe(conectar(bloqueado))).codigo).toBe('EXTENSAO_AUTORIZACAO_INVALIDA');

    const apagado = await novoCodigo();
    identidade.falsos.usuarios.porId.delete(usuarioId);
    expect((await erroDe(conectar(apagado))).codigo).toBe('EXTENSAO_AUTORIZACAO_INVALIDA');
    expect(sessoesExtensao()).toHaveLength(0);
  });

  it('RF05: a autorização cai junto com a sessão do app que a deu', async () => {
    const encerrada = await novoCodigo();
    await identidade.falsos.sessoes.removerTodasDoUsuario(usuarioId);
    // Outra sessão do app (ex.: a nova depois de ativar a 2FA) não salva a autorização antiga.
    await abrirSessaoApp(identidade, usuarioId, 'org-1');
    expect((await erroDe(conectar(encerrada))).contexto).toEqual({ motivo: 'SESSAO_ENCERRADA' });
    expect(sessoesExtensao()).toHaveLength(0);
  });

  it('RF05: uma sessão da extensão não autoriza outra', async () => {
    await conectar(await novoCodigo());
    sessaoId = sessoesExtensao()[0]?.id ?? '';
    expect((await erroDe(conectar(await novoCodigo()))).contexto).toEqual({
      motivo: 'SESSAO_ENCERRADA',
    });
  });

  it('RF10 e RF15: desconectar encerra só a sessão da extensão e audita', async () => {
    await conectar(await novoCodigo());
    const daExtensao = sessoesExtensao()[0]?.id ?? '';
    identidade.falsos.auditoria.registros.length = 0;
    const base = { usuarioId, ip: '203.0.113.9', rastreio: 'r-2' };
    await kit.desconectar.executar({ ...base, sessaoId: daExtensao, organizacaoId: 'org-1' });
    expect(identidade.falsos.sessoes.doUsuario(usuarioId).map(({ id }) => id)).toEqual([sessaoId]);
    expect(identidade.falsos.auditoria.registros).toMatchObject([
      {
        acao: 'extensao.desconectada',
        atorId: usuarioId,
        organizacaoId: 'org-1',
        recursoId: daExtensao,
        dados: { extensaoId: ID_EXTENSAO },
      },
    ]);

    await conectar(await novoCodigo());
    const outra = sessoesExtensao()[0]?.id ?? '';
    await kit.desconectar.executar({ ...base, sessaoId: outra, organizacaoId: null });
    expect(identidade.falsos.auditoria.registros.at(-1)).not.toHaveProperty('organizacaoId');
  });

  it('RF12: lista no máximo 50 pedidos da organização da sessão', async () => {
    expect(await kit.listar.executar({ organizacaoId: 'org-1' })).toEqual([]);
    expect(kit.pedidos.chamadas).toEqual([{ organizacaoId: 'org-1', maximo: 50 }]);
  });
});
