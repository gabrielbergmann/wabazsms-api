import { beforeEach, describe, expect, it } from '@jest/globals';
import type { Request } from 'express';
import {
  abrirSessaoApp,
  desafioPkce,
  ESTADO_EXTENSAO,
  ID_EXTENSAO,
  type KitExtensao,
  montarExtensao,
  VERIFICADOR_EXTENSAO,
} from '../../../../test/falsos/extensao';
import {
  criarKitIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../test/falsos/identidade';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { ExtensaoControlador } from './extensao.controlador';
import {
  autorizarExtensaoEsquema,
  conectarExtensaoEsquema,
  extensaoConectadaEsquema,
  listaPedidosExtensaoEsquema,
} from './extensao.esquemas';
import { organizacaoAtiva, paraListaPedidosExtensao } from './mapeadores';

const AUTORIZACAO = {
  extensaoId: ID_EXTENSAO,
  desafio: desafioPkce(VERIFICADOR_EXTENSAO),
  estado: ESTADO_EXTENSAO,
};
const PEDIDO_ID = '0193a3f2-0000-7000-8000-000000000001';
const EM = new Date('2026-12-15T12:00:00.000Z');

describe('apresentação da extensão (spec 012)', () => {
  let identidade: KitIdentidade;
  let kit: KitExtensao;
  let controlador: ExtensaoControlador;
  let usuario: UsuarioAutenticado;

  beforeEach(async () => {
    identidade = await criarKitIdentidade();
    kit = montarExtensao(identidade);
    controlador = new ExtensaoControlador(kit.autorizar, kit.conectar, kit.listar, kit.desconectar);
    const usuarioId = semearUsuario(identidade.falsos).id;
    usuario = {
      usuarioId,
      sessaoId: await abrirSessaoApp(identidade, usuarioId, 'org-1'),
      organizacaoId: 'org-1',
      perfilPlataforma: null,
      segundoFatorVerificado: true,
      emailConfirmado: true,
      cadastroCompleto: true,
      doisFatoresAtivo: true,
      ip: '203.0.113.7',
      requestId: 'req-1',
    };
  });

  async function conectar(agenteUsuario?: string) {
    const { enderecoRetorno } = await controlador.autorizar(AUTORIZACAO, usuario);
    const codigo = new URL(enderecoRetorno).searchParams.get('codigo') ?? '';
    return controlador.conectar(
      { extensaoId: ID_EXTENSAO, codigo, verificador: VERIFICADOR_EXTENSAO },
      { ip: '203.0.113.9', requestId: 'req-2' },
      Object.assign(Object.create(null) as Request, { get: () => agenteUsuario }),
    );
  }

  const daExtensao = () =>
    identidade.falsos.sessoes
      .doUsuario(usuario.usuarioId)
      .filter((sessao) => sessao.tipo === 'EXTENSAO');

  it('autoriza, conecta e desconecta no contrato público', async () => {
    const conectada = await conectar('Chrome/140');
    expect(extensaoConectadaEsquema.parse(conectada)).toEqual(conectada);
    expect(conectada).toMatchObject({
      usuario: { nome: 'Maria Souza' },
      organizacao: { nome: 'Loja Exemplo' },
    });
    const [sessao] = daExtensao();
    expect(sessao).toMatchObject({ ip: '203.0.113.9', agenteUsuario: 'Chrome/140' });

    await controlador.desconectar({ ...usuario, sessaoId: sessao?.id ?? '' });
    expect(daExtensao()).toHaveLength(0);
  });

  it('aceita a troca sem User-Agent', async () => {
    await conectar();
    expect(daExtensao()[0]?.agenteUsuario).toBe('');
  });

  it('RF13: a leitura tem só os seis campos, mesmo que o pedido traga outros', async () => {
    const pedido = {
      id: PEDIDO_ID,
      numeroTelefone: '+5511988427301',
      status: 'CODIGO_RECEBIDO' as const,
      codigoRecebido: '482915',
      codigoRecebidoEm: EM,
      janelaExpiraEm: EM,
    };
    const comExtras = { ...pedido, precoCentavos: 1300, textoSms: 'texto' };
    kit.pedidos.itens = [comExtras, { ...pedido, codigoRecebido: null, codigoRecebidoEm: null }];
    const lista = await controlador.pedidos(usuario);
    // `.strict()`: qualquer campo a mais na resposta reprova o contrato.
    expect(listaPedidosExtensaoEsquema.parse(lista)).toEqual(lista);
    expect(lista.itens[0]).toEqual({
      ...pedido,
      codigoRecebidoEm: EM.toISOString(),
      janelaExpiraEm: EM.toISOString(),
    });
    expect(lista.itens[1]).toMatchObject({ codigoRecebido: null, codigoRecebidoEm: null });
    expect(listaPedidosExtensaoEsquema.safeParse({ itens: [comExtras] }).success).toBe(false);
    expect(paraListaPedidosExtensao([])).toEqual({ itens: [] });
  });

  it('sem organização ativa recusa', () => {
    expect(() => organizacaoAtiva({ ...usuario, organizacaoId: null })).toThrow(ErroDominio);
  });

  it('valida as entradas: formato exato e nenhum campo a mais', () => {
    expect(autorizarExtensaoEsquema.safeParse(AUTORIZACAO).success).toBe(true);
    const troca = {
      extensaoId: ID_EXTENSAO,
      codigo: 'c'.repeat(43),
      verificador: VERIFICADOR_EXTENSAO,
    };
    expect(conectarExtensaoEsquema.safeParse(troca).success).toBe(true);
    for (const invalida of [
      { ...AUTORIZACAO, extensaoId: 'evil.com/' },
      { ...AUTORIZACAO, desafio: 'curto' },
      { ...AUTORIZACAO, estado: 'a&b=c' },
      { ...AUTORIZACAO, enderecoRetorno: 'https://exemplo.com' },
    ]) {
      expect(autorizarExtensaoEsquema.safeParse(invalida).success).toBe(false);
    }
    for (const invalida of [
      { ...troca, codigo: 'curto' },
      { ...troca, verificador: 'a'.repeat(42) },
      { ...troca, verificador: 'a'.repeat(129) },
      { ...troca, usuarioId: 'u1' },
    ]) {
      expect(conectarExtensaoEsquema.safeParse(invalida).success).toBe(false);
    }
  });
});
