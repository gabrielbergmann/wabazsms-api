import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  criarPedido,
  type KitPedidos,
  montarPedidos,
  ORGANIZACAO_ID,
  USUARIO_ID,
} from '../../../../test/falsos/pedidos';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { organizacaoAtiva } from './mapeadores';
import { PedidosControlador } from './pedidos.controlador';
import {
  criarPedidoEsquema,
  listarPedidosEsquema,
  paginaPedidosEsquema,
  pedidoDetalheEsquema,
  pedidoResumoEsquema,
  precosEsquema,
} from './pedidos.esquemas';
import { PrecosControlador } from './precos.controlador';

const USUARIO: UsuarioAutenticado = {
  usuarioId: USUARIO_ID,
  sessaoId: 's1',
  organizacaoId: ORGANIZACAO_ID,
  perfilPlataforma: null,
  segundoFatorVerificado: true,
  emailConfirmado: true,
  cadastroCompleto: true,
  doisFatoresAtivo: false,
  ip: '203.0.113.7',
  requestId: 'req-1',
};

/** Campos que identificariam o fornecedor ou o custo (RNF05). */
const PROIBIDOS = /provedor|fornecedor|operadora|custo|referencia/i;

function controlador(kit: KitPedidos): PedidosControlador {
  return new PedidosControlador(kit.criar, kit.listar, kit.obter, kit.cancelar, kit.novoSms);
}

describe('apresentação dos pedidos', () => {
  let kit: KitPedidos;

  beforeEach(() => {
    kit = montarPedidos();
  });

  it('cria o pedido e devolve o PedidoDetalhe do contrato', async () => {
    const resposta = await controlador(kit).criar(
      { nivel: 'SILVER', aceiteVendaConcluida: true },
      USUARIO,
    );
    expect(resposta).toMatchObject({
      nivel: 'SILVER',
      status: 'AGUARDANDO_CODIGO',
      motivoCancelamento: null,
      precoCentavos: 1300,
      numeroTelefone: '+5511988427301',
      codigoRecebido: null,
      codigoApagado: false,
      janelaExpiraEm: '2026-12-03T12:20:00.000Z',
      tentativaPrazoEm: '2026-12-03T12:10:00.000Z',
      cancelavelApos: '2026-12-03T12:02:00.000Z',
      podeCancelar: false,
      podeSolicitarNovoSms: false,
      tentativaAtual: 1,
      tentativasMaximas: 2,
      criadoPor: { usuarioId: USUARIO_ID, nome: 'Maria Souza' },
      origem: 'APP',
      ativacaoWaba: null,
      estorno: null,
      finalizadoEm: null,
    });
    expect(resposta.linhaDoTempo[1]).toEqual({
      tipo: 'NUMERO_OBTIDO',
      ocorridoEm: '2026-12-03T12:00:00.000Z',
      descricao: 'Número obtido: +55 11 98842-7301',
    });
    expect(pedidoDetalheEsquema.safeParse({ ...resposta, id: crypto.randomUUID() }).success).toBe(
      true,
    );
    expect(kit.auditoria.entradas[0]).toMatchObject({ ip: '203.0.113.7', rastreio: 'req-1' });

    const comWaba = await controlador(kit).criar(
      {
        nivel: 'SILVER',
        aceiteVendaConcluida: true,
        ativacaoWaba: { wabaId: crypto.randomUUID(), nomeExibicao: 'Loja' },
      },
      USUARIO,
    );
    expect(comWaba.ativacaoWaba).toMatchObject({ nomeExibicao: 'Loja' });
  });

  it('lista, obtém, pede novo SMS e cancela pela organização ativa', async () => {
    const { dados } = await criarPedido(kit);
    const pagina = await controlador(kit).listar(
      { pagina: 1, tamanho: 20, status: ['AGUARDANDO_CODIGO'], nivel: 'SILVER' },
      USUARIO,
    );
    expect(pagina).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });
    expect(pagina.itens[0]).toEqual({
      id: dados.id,
      nivel: 'SILVER',
      status: 'AGUARDANDO_CODIGO',
      precoCentavos: 1300,
      numeroTelefone: '+5511988427301',
      codigoRecebido: null,
      criadoPor: { usuarioId: USUARIO_ID, nome: 'Maria Souza' },
      origem: 'APP',
      criadoEm: '2026-12-03T12:00:00.000Z',
      finalizadoEm: null,
    });
    expect(
      paginaPedidosEsquema.safeParse({
        ...pagina,
        itens: pagina.itens.map((item) => ({ ...item, id: crypto.randomUUID() })),
      }).success,
    ).toBe(true);
    await controlador(kit).listar(
      { pagina: 1, tamanho: 20, usuarioId: USUARIO_ID, de: '2026-12-01', ate: '2026-12-03' },
      USUARIO,
    );
    expect(kit.pedidos.ultimoFiltro).toMatchObject({ usuarioId: USUARIO_ID });

    expect((await controlador(kit).obter({ id: dados.id }, USUARIO)).id).toBe(dados.id);

    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '123456');
    await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId });
    kit.relogio.avancarSegundos(60);
    const comNovoSms = await controlador(kit).novoSms({ id: dados.id }, USUARIO);
    expect(comNovoSms.codigoRecebido).toBe('123456');
    expect(comNovoSms.codigoRecebidoEm).toBe('2026-12-03T12:00:00.000Z');

    const outro = (await criarPedido(kit)).dados;
    kit.relogio.avancarSegundos(120);
    const cancelado = await controlador(kit).cancelar({ id: outro.id }, USUARIO);
    expect(cancelado).toMatchObject({
      status: 'CANCELADO',
      motivoCancelamento: 'CLIENTE',
      finalizadoEm: '2026-12-03T12:03:00.000Z',
    });
  });

  it('estorno aparece no detalhe', async () => {
    const { dados } = await criarPedido(kit);
    const tentativaId = dados.tentativaAtualId ?? '';
    kit.numeros.entregarCodigo(tentativaId, '1');
    await kit.registrarCodigo.executar({ pedidoId: dados.id, tentativaId });
    await kit.estornar.executar({ pedidoId: dados.id, motivo: 'm', autorUsuarioId: 'sa' });
    const detalhe = await controlador(kit).obter({ id: dados.id }, USUARIO);
    expect(detalhe.estorno).toEqual({
      valorCentavos: 1300,
      estornadoEm: '2026-12-03T12:00:00.000Z',
    });
  });

  it('pedido sem número: prazos nulos e finalizado na listagem', async () => {
    kit.numeros.proximos = [null];
    const cancelado = await controlador(kit).criar(
      { nivel: 'BRONZE', aceiteVendaConcluida: true },
      USUARIO,
    );
    expect(cancelado).toMatchObject({
      status: 'CANCELADO',
      motivoCancelamento: 'SEM_NUMERO_DISPONIVEL',
      numeroTelefone: null,
      tentativaPrazoEm: null,
      cancelavelApos: null,
      tentativaAtual: 0,
    });
    const pagina = await controlador(kit).listar({ pagina: 1, tamanho: 20 }, USUARIO);
    expect(pagina.itens[0]?.finalizadoEm).toBe('2026-12-03T12:00:00.000Z');
  });

  it('sem organização ativa recusa', () => {
    expect(() => organizacaoAtiva({ ...USUARIO, organizacaoId: null })).toThrow(
      'PEDIDO_SEM_ORGANIZACAO_ATIVA',
    );
  });

  it('preços por nível', async () => {
    const precos = await new PrecosControlador(kit.consultarPrecos).consultar();
    expect(precosEsquema.safeParse(precos).success).toBe(true);
    expect(precos.itens.map((item) => item.precoCentavos)).toEqual([900, 1300, 1900]);
  });
});

describe('esquemas dos pedidos', () => {
  it('valida o corpo da criação', () => {
    const wabaId = crypto.randomUUID();
    expect(
      criarPedidoEsquema.safeParse({ nivel: 'GOLD', aceiteVendaConcluida: true }).success,
    ).toBe(true);
    expect(
      criarPedidoEsquema.safeParse({
        nivel: 'GOLD',
        aceiteVendaConcluida: true,
        ativacaoWaba: { wabaId, nomeExibicao: 'Loja\nExemplo' },
      }).success,
    ).toBe(false);
    expect(
      criarPedidoEsquema.safeParse({
        nivel: 'GOLD',
        aceiteVendaConcluida: true,
        ativacaoWaba: { wabaId, nomeExibicao: 'ab' },
      }).success,
    ).toBe(false);
    expect(
      criarPedidoEsquema.safeParse({ nivel: 'gold', aceiteVendaConcluida: true }).success,
    ).toBe(false);
    expect(
      criarPedidoEsquema.safeParse({ nivel: 'GOLD', aceiteVendaConcluida: true, extra: 1 }).success,
    ).toBe(false);
  });

  it('lê a lista de status separada por vírgula e as datas', () => {
    expect(
      listarPedidosEsquema.parse({
        status: 'AGUARDANDO_CODIGO, CODIGO_RECEBIDO',
        de: '2026-12-01',
      }),
    ).toEqual({
      pagina: 1,
      tamanho: 20,
      status: ['AGUARDANDO_CODIGO', 'CODIGO_RECEBIDO'],
      de: '2026-12-01',
    });
    expect(listarPedidosEsquema.safeParse({ status: 'PERDIDO' }).success).toBe(false);
    expect(listarPedidosEsquema.safeParse({ de: '01/12/2026' }).success).toBe(false);
    expect(listarPedidosEsquema.safeParse({ tamanho: '101' }).success).toBe(false);
  });

  it('nenhum contrato expõe fornecedor ou custo (RNF05)', () => {
    const campos = [
      ...Object.keys(pedidoDetalheEsquema.shape),
      ...Object.keys(pedidoResumoEsquema.shape),
      ...Object.keys(precosEsquema.shape.itens.element.shape),
    ];
    expect(campos.filter((campo) => PROIBIDOS.test(campo))).toEqual([]);
  });
});
