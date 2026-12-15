import { describe, expect, it, jest } from '@jest/globals';
import { desafioPkce, VERIFICADOR_EXTENSAO } from '../../../../../test/falsos/extensao';
import {
  criarKitOrganizacoes,
  semearMembro,
  semearOrganizacao,
} from '../../../../../test/falsos/organizacoes';
import {
  criarPedido,
  montarPedidos,
  ORGANIZACAO_ID,
  OUTRA_ORGANIZACAO_ID,
} from '../../../../../test/falsos/pedidos';
import { ObterAcessoDoUsuarioCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-acesso-do-usuario.caso-de-uso';
import { ObterOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-organizacao.caso-de-uso';
import { OrganizacoesExtensaoAdaptador } from './organizacoes-extensao.adaptador';
import { PedidosExtensaoAdaptador } from './pedidos-extensao.adaptador';
import { SegredosExtensaoNode } from './segredos-extensao.node';

describe('SegredosExtensaoNode (RNF01 e RF03)', () => {
  const segredos = new SegredosExtensaoNode();

  it('gera códigos diferentes de 256 bits e o hash SHA-256 deles', () => {
    const primeiro = segredos.gerarCodigo();
    expect(Buffer.from(primeiro.codigo, 'base64url')).toHaveLength(32);
    expect(primeiro.hash).toBe(segredos.hash(primeiro.codigo));
    expect(primeiro.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(segredos.gerarCodigo().codigo).not.toBe(primeiro.codigo);
  });

  it('confere o PKCE S256 com o exemplo da RFC 7636', () => {
    const desafio = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
    expect(desafioPkce(VERIFICADOR_EXTENSAO)).toBe(desafio);
    expect(segredos.verificadorConfere(VERIFICADOR_EXTENSAO, desafio)).toBe(true);
    expect(segredos.verificadorConfere(`${VERIFICADOR_EXTENSAO}x`, desafio)).toBe(false);
    // `plain` não existe: o próprio verificador como desafio é recusado.
    expect(segredos.verificadorConfere(VERIFICADOR_EXTENSAO, VERIFICADOR_EXTENSAO)).toBe(false);
    expect(segredos.verificadorConfere(VERIFICADOR_EXTENSAO, 'curto')).toBe(false);
  });
});

describe('OrganizacoesExtensaoAdaptador (RF05)', () => {
  it('só deixa ler pedidos quem é membro ativo de organização ativa', async () => {
    const { modulo, falsos } = await criarKitOrganizacoes();
    const adaptador = new OrganizacoesExtensaoAdaptador(
      modulo.get(ObterAcessoDoUsuarioCasoDeUso),
      modulo.get(ObterOrganizacaoCasoDeUso),
    );
    const ativa = await semearOrganizacao(falsos, { nome: 'Loja Ativa' });
    const bloqueada = await semearOrganizacao(falsos, { status: 'BLOQUEADA' });
    const pode = (organizacaoId: string, usuarioId: string) =>
      adaptador.podeLerPedidos({
        organizacaoId,
        usuarioId,
        doisFatoresAtivo: false,
        segundoFatorVerificado: false,
      });

    for (const perfil of ['ADMIN', 'OPERADOR', 'FINANCEIRO'] as const) {
      const membro = await semearMembro(falsos, ativa.id, { perfil });
      expect(await pode(ativa.id, membro.usuarioId)).toBe(true);
    }
    const desativado = await semearMembro(falsos, ativa.id, { status: 'DESATIVADO' });
    expect(await pode(ativa.id, desativado.usuarioId)).toBe(false);
    expect(await pode(ativa.id, 'quem-nao-e-membro')).toBe(false);
    const daBloqueada = await semearMembro(falsos, bloqueada.id);
    expect(await pode(bloqueada.id, daBloqueada.usuarioId)).toBe(false);
    expect(await adaptador.nome(ativa.id)).toBe('Loja Ativa');
  });
});

describe('PedidosExtensaoAdaptador (RF12 e RF13)', () => {
  it('traz só os abertos da organização, do mais novo, com os seis campos', async () => {
    const kit = montarPedidos();
    const adaptador = new PedidosExtensaoAdaptador(kit.listar);
    const cancelado = await criarPedido(kit);
    kit.relogio.avancarSegundos(300);
    await kit.cancelar.executar({
      organizacaoId: ORGANIZACAO_ID,
      pedidoId: cancelado.dados.id,
      usuarioId: cancelado.dados.usuarioId,
      chaveApiId: null,
    });
    const comCodigo = await criarPedido(kit);
    const { tentativaAtualId } = comCodigo.dados;
    if (tentativaAtualId === null) throw new Error('pedido sem tentativa');
    kit.numeros.entregarCodigo(tentativaAtualId, '482915');
    await kit.registrarCodigo.executar({
      pedidoId: comCodigo.dados.id,
      tentativaId: tentativaAtualId,
    });
    kit.relogio.avancarSegundos(1);
    const aguardando = await criarPedido(kit);

    const abertos = await adaptador.listarAbertos(ORGANIZACAO_ID, 50);
    expect(abertos).toEqual([
      {
        id: aguardando.dados.id,
        numeroTelefone: aguardando.dados.numeroTelefone,
        status: 'AGUARDANDO_CODIGO',
        codigoRecebido: null,
        codigoRecebidoEm: null,
        janelaExpiraEm: aguardando.dados.janelaExpiraEm,
      },
      {
        id: comCodigo.dados.id,
        numeroTelefone: comCodigo.dados.numeroTelefone,
        status: 'CODIGO_RECEBIDO',
        codigoRecebido: '482915',
        codigoRecebidoEm: expect.any(Date),
        janelaExpiraEm: comCodigo.dados.janelaExpiraEm,
      },
    ]);
    expect(await adaptador.listarAbertos(ORGANIZACAO_ID, 1)).toHaveLength(1);
    expect(await adaptador.listarAbertos(OUTRA_ORGANIZACAO_ID, 50)).toEqual([]);
  });

  it('descarta pedido de outro status, mesmo que a listagem o devolva', async () => {
    const kit = montarPedidos();
    const { dados, criadoPor, origem, valorCapturado } = await criarPedido(kit);
    jest.spyOn(kit.listar, 'executar').mockResolvedValue({
      itens: [{ dados: { ...dados, status: 'CONCLUIDO' }, criadoPor, origem, valorCapturado }],
      total: 1,
      pagina: 1,
      tamanho: 50,
    });
    expect(await new PedidosExtensaoAdaptador(kit.listar).listarAbertos('org', 50)).toEqual([]);
  });
});
