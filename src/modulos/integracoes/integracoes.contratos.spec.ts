import { describe, expect, it } from '@jest/globals';
import { z } from 'zod';
import {
  criarPedido,
  montarPedidos,
  ORGANIZACAO_ID,
  USUARIO_ID,
} from '../../../test/falsos/pedidos';
import { ErroDominio } from '../../compartilhado/dominio/erro-dominio';
import { carteiraResumoEsquema } from '../carteira/apresentacao/carteira.esquemas';
import { RecargaConfirmadaEvento } from '../pagamentos/dominio/pagamentos.eventos';
import { paraPedidoDetalhe, paraPedidoResumo } from '../pedidos/apresentacao/mapeadores';
import {
  paginaPedidosEsquema,
  pedidoDetalheEsquema,
  pedidoResumoEsquema,
  precosEsquema,
} from '../pedidos/apresentacao/pedidos.esquemas';
import { TIPOS_EVENTO_PEDIDO } from '../pedidos/dominio/evento-pedido';
import { NIVEIS_PEDIDO } from '../pedidos/dominio/nivel';
import { MOTIVOS_CANCELAMENTO_PEDIDO, STATUS_PEDIDO } from '../pedidos/dominio/pedido.entidade';
import {
  PedidoCanceladoEvento,
  PedidoCodigoRecebidoEvento,
  PedidoExpiradoEvento,
  PedidoNumeroObtidoEvento,
} from '../pedidos/dominio/pedidos.eventos';
import type {
  EventoParaWebhooks,
  RegistrarEventoParaWebhooksCasoDeUso,
} from './aplicacao/casos-de-uso/registrar-evento-para-webhooks.caso-de-uso';
import {
  MOTIVOS_CANCELAMENTO_PUBLICO,
  NIVEIS_PEDIDO_PUBLICO,
  STATUS_PEDIDO_PUBLICO,
  TIPOS_EVENTO_PEDIDO_PUBLICO,
} from './aplicacao/contratos-publicos';
import {
  paginaPedidosPublicosEsquema,
  pedidoPublicoEsquema,
  pedidoResumoPublicoEsquema,
  precosPublicosEsquema,
  saldoPublicoEsquema,
} from './apresentacao/integracoes.esquemas';
import { TIPOS_EVENTO_WEBHOOK } from './dominio/tipo-evento-webhook';
import { PedidosIntegracoesAdaptador } from './infraestrutura/adaptadores/pedidos-integracoes.adaptador';
import {
  EVENTO_PEDIDO_CANCELADO,
  EVENTO_PEDIDO_CODIGO_RECEBIDO,
  EVENTO_PEDIDO_EXPIRADO,
  EVENTO_PEDIDO_NUMERO_OBTIDO,
  EVENTO_RECARGA_CONFIRMADA,
  OuvintesWebhooks,
} from './infraestrutura/eventos/ouvintes-webhooks';

// Contratos repetidos no módulo integracoes por causa da regra de fronteiras (um módulo não
// importa o domínio nem a apresentação de outro). Este teste fica na raiz do módulo, fora das
// camadas, e confere que a cópia continua igual à fonte (specs 006 e 004).

/** JSON Schema da estrutura do esquema. */
function semIds(esquema: z.ZodType): unknown {
  // Registro vazio: sem `id` nem descrição, só a estrutura (os nomes no OpenAPI diferem).
  const estrutura: Record<string, unknown> = {
    ...z.toJSONSchema(esquema, {
      target: 'openapi-3.0',
      metadata: z.registry<{ id?: string }>(),
    }),
  };
  delete estrutura['$schema'];
  return estrutura;
}

describe('contratos públicos iguais aos da 006 e da 004', () => {
  it('enums de pedido iguais aos do domínio de pedidos', () => {
    expect(NIVEIS_PEDIDO_PUBLICO).toEqual(NIVEIS_PEDIDO);
    expect(STATUS_PEDIDO_PUBLICO).toEqual(STATUS_PEDIDO);
    expect(MOTIVOS_CANCELAMENTO_PUBLICO).toEqual(MOTIVOS_CANCELAMENTO_PEDIDO);
    expect(TIPOS_EVENTO_PEDIDO_PUBLICO).toEqual(TIPOS_EVENTO_PEDIDO);
  });

  it('esquemas de resposta de pedido iguais aos da 006 (RF13: mesma representação)', () => {
    expect(semIds(pedidoPublicoEsquema)).toEqual(semIds(pedidoDetalheEsquema));
    expect(semIds(pedidoResumoPublicoEsquema)).toEqual(semIds(pedidoResumoEsquema));
    expect(semIds(paginaPedidosPublicosEsquema)).toEqual(semIds(paginaPedidosEsquema));
  });

  it('preços: os campos públicos existem na resposta da 006 com o mesmo tipo', () => {
    const app = semIds(precosEsquema) as {
      properties: { itens: { items: { properties: Record<string, unknown> } } };
    };
    const publico = semIds(precosPublicosEsquema) as typeof app;
    for (const [campo, tipo] of Object.entries(publico.properties.itens.items.properties)) {
      expect([campo, app.properties.itens.items.properties[campo]]).toEqual([campo, tipo]);
    }
  });

  it('saldo: os campos públicos existem no resumo da carteira com o mesmo tipo (004)', () => {
    const carteira = semIds(carteiraResumoEsquema) as { properties: Record<string, unknown> };
    const publico = semIds(saldoPublicoEsquema) as typeof carteira;
    for (const [campo, tipo] of Object.entries(publico.properties)) {
      expect([campo, carteira.properties[campo]]).toEqual([campo, tipo]);
    }
  });

  it('nomes dos eventos iguais aos publicados pela 006 e pela 004 (RF20)', () => {
    expect(EVENTO_PEDIDO_NUMERO_OBTIDO).toBe(PedidoNumeroObtidoEvento.NOME);
    expect(EVENTO_PEDIDO_CODIGO_RECEBIDO).toBe(PedidoCodigoRecebidoEvento.NOME);
    expect(EVENTO_PEDIDO_CANCELADO).toBe(PedidoCanceladoEvento.NOME);
    expect(EVENTO_PEDIDO_EXPIRADO).toBe(PedidoExpiradoEvento.NOME);
    expect(EVENTO_RECARGA_CONFIRMADA).toBe(RecargaConfirmadaEvento.NOME);
    expect([...TIPOS_EVENTO_WEBHOOK]).toEqual([
      PedidoNumeroObtidoEvento.NOME,
      PedidoCodigoRecebidoEvento.NOME,
      PedidoCanceladoEvento.NOME,
      PedidoExpiradoEvento.NOME,
      RecargaConfirmadaEvento.NOME,
    ]);
  });
});

describe('ouvintes recebem os eventos de domínio de verdade', () => {
  it('repassam organização, recurso e momento de cada um dos cinco eventos', async () => {
    const recebidos: EventoParaWebhooks[] = [];
    const registrar = {
      executar: (evento: EventoParaWebhooks) => {
        recebidos.push(evento);
        return Promise.resolve();
      },
    } as unknown as RegistrarEventoParaWebhooksCasoDeUso;
    const logger = {
      setContext: () => undefined,
      error: () => undefined,
    } as unknown as ConstructorParameters<typeof OuvintesWebhooks>[1];
    const ouvintes = new OuvintesWebhooks(registrar, logger);
    const quando = new Date('2026-12-07T12:00:00.000Z');

    await ouvintes.aoObterNumero(
      new PedidoNumeroObtidoEvento('p1', 'o1', '+5511988427310', 1, null, quando),
    );
    await ouvintes.aoReceberCodigo(new PedidoCodigoRecebidoEvento('p1', 'o1', true, quando));
    await ouvintes.aoCancelar(new PedidoCanceladoEvento('p1', 'o1', 'CLIENTE', quando));
    await ouvintes.aoExpirar(new PedidoExpiradoEvento('p1', 'o1', quando));
    await ouvintes.aoConfirmarRecarga(
      new RecargaConfirmadaEvento('r1', 'o1', 'u1', 5000n, 12_300n, quando),
    );

    const doPedido = (tipo: string) => ({
      tipo,
      organizacaoId: 'o1',
      pedidoId: 'p1',
      ocorridoEm: quando,
    });
    expect(recebidos).toEqual([
      doPedido('pedido.numero_obtido'),
      doPedido('pedido.codigo_recebido'),
      doPedido('pedido.cancelado'),
      doPedido('pedido.expirado'),
      {
        tipo: 'carteira.recarga_confirmada',
        organizacaoId: 'o1',
        recargaId: 'r1',
        valorCentavos: 5000,
        saldoDisponivelCentavos: 12_300,
        ocorridoEm: quando,
      },
    ]);
  });
});

describe('PedidosIntegracoesAdaptador sobre os casos de uso da 006', () => {
  const AUTOR = {
    organizacaoId: ORGANIZACAO_ID,
    usuarioId: USUARIO_ID,
    chaveApiId: '0193a3f2-0000-7000-8000-0000000000ee',
    ip: '198.51.100.7',
    rastreio: 'req-api',
  };

  function adaptador(kit: ReturnType<typeof montarPedidos>): PedidosIntegracoesAdaptador {
    return new PedidosIntegracoesAdaptador(
      kit.interno,
      kit.criar,
      kit.obter,
      kit.listar,
      kit.novoSms,
      kit.cancelar,
      kit.consultarPrecos,
    );
  }

  it('cria pela chave (origem API, auditoria com a chave) e devolve o PedidoDetalhe da 006', async () => {
    const kit = montarPedidos();
    const pedidos = adaptador(kit);
    const criado = await pedidos.criar(AUTOR, 'SILVER');
    const doApp = paraPedidoDetalhe(
      await kit.obter.executar({ organizacaoId: ORGANIZACAO_ID, pedidoId: criado.id }),
    );
    expect(criado).toEqual(doApp);
    expect(criado.origem).toBe('API');
    expect(criado.ativacaoWaba).toBeNull();
    expect(kit.auditoria.entradas.at(-1)).toMatchObject({
      acao: 'pedido.criado',
      atorTipo: 'CHAVE_API',
      atorId: AUTOR.chaveApiId,
      ip: AUTOR.ip,
      rastreio: AUTOR.rastreio,
    });
    expect(await pedidos.obter(ORGANIZACAO_ID, criado.id)).toEqual(doApp);
  });

  it('lista, pede novo SMS, cancela e consulta preços pelos casos de uso da 006', async () => {
    const kit = montarPedidos();
    const pedidos = adaptador(kit);
    const detalhe = await criarPedido(kit);
    const pagina = await pedidos.listar(ORGANIZACAO_ID, { pagina: 1, tamanho: 20 });
    const doApp = await kit.listar.executar({
      organizacaoId: ORGANIZACAO_ID,
      pagina: 1,
      tamanho: 20,
    });
    expect(pagina).toEqual({ ...doApp, itens: doApp.itens.map(paraPedidoResumo) });
    expect(pagina.itens.map((item) => item.id)).toEqual([detalhe.dados.id]);

    await expect(pedidos.solicitarNovoSms(ORGANIZACAO_ID, detalhe.dados.id)).rejects.toBeInstanceOf(
      ErroDominio,
    );
    kit.relogio.avancarSegundos(3 * 60);
    const cancelado = await pedidos.cancelar(AUTOR, detalhe.dados.id);
    expect(cancelado.status).toBe('CANCELADO');

    const precos = await pedidos.precos();
    const doAppPrecos = await kit.consultarPrecos.executar();
    expect(precos).toEqual(
      doAppPrecos.itens.map(({ nivel, precoCentavos, disponivel }) => ({
        nivel,
        precoCentavos,
        disponivel,
      })),
    );
  });

  it('dados do evento: campos públicos do pedido; pedido que não existe dá null', async () => {
    const kit = montarPedidos();
    const pedidos = adaptador(kit);
    const detalhe = await criarPedido(kit);
    const evento = await pedidos.paraEvento(detalhe.dados.id);
    expect(evento).toEqual({
      id: detalhe.dados.id,
      nivel: 'SILVER',
      status: detalhe.dados.status,
      numeroTelefone: detalhe.dados.numeroTelefone,
      codigoRecebido: null,
      precoCentavos: 1300,
      criadoEm: detalhe.dados.criadoEm,
      atualizadoEm: detalhe.dados.atualizadoEm,
    });
    expect(await pedidos.paraEvento('0193a3f2-0000-7000-8000-0000000000ff')).toBeNull();
  });

  it('outro erro da consulta sobe', async () => {
    const kit = montarPedidos();
    const falha = new Error('banco fora');
    const consulta = { executar: () => Promise.reject(falha) } as unknown as typeof kit.interno;
    const pedidos = new PedidosIntegracoesAdaptador(
      consulta,
      kit.criar,
      kit.obter,
      kit.listar,
      kit.novoSms,
      kit.cancelar,
      kit.consultarPrecos,
    );
    await expect(pedidos.paraEvento('p1')).rejects.toBe(falha);
  });
});
