import { describe, expect, it } from '@jest/globals';
import {
  MENSAGEM_EVENTO_TESTE,
  type PedidoEventoWebhook,
  serializarCorpoEvento,
} from './corpo-evento-webhook';

const T0 = new Date('2026-12-07T12:00:00.000Z');
const pedido: PedidoEventoWebhook = {
  id: 'p1',
  nivel: 'SILVER',
  status: 'CODIGO_RECEBIDO',
  numeroTelefone: '+5511988427310',
  codigoRecebido: '482915',
  precoCentavos: 1300,
  criadoEm: T0,
  atualizadoEm: T0,
};

const base = { eventoId: 'ev1', organizacaoId: 'o1', criadoEm: T0 };

describe('serializarCorpoEvento', () => {
  it('pedido.codigo_recebido leva o código, na ordem do contrato', () => {
    const corpo = serializarCorpoEvento({
      ...base,
      dados: { tipo: 'pedido.codigo_recebido', pedido },
    });
    expect(corpo).toBe(
      '{"id":"ev1","tipo":"pedido.codigo_recebido","criadoEm":"2026-12-07T12:00:00.000Z",' +
        '"organizacaoId":"o1","dados":{"pedido":{"id":"p1","nivel":"SILVER",' +
        '"status":"CODIGO_RECEBIDO","numeroTelefone":"+5511988427310","codigoRecebido":"482915",' +
        '"precoCentavos":1300,"criadoEm":"2026-12-07T12:00:00.000Z",' +
        '"atualizadoEm":"2026-12-07T12:00:00.000Z"}}}',
    );
  });

  it('os outros eventos de pedido não levam o código (RF28)', () => {
    const corpo = serializarCorpoEvento({
      ...base,
      dados: { tipo: 'pedido.numero_obtido', pedido },
    });
    expect(corpo).not.toContain('codigoRecebido');
    expect(corpo).not.toContain('482915');
  });

  it('recarga confirmada e teste', () => {
    const recarga = JSON.parse(
      serializarCorpoEvento({
        ...base,
        dados: {
          tipo: 'carteira.recarga_confirmada',
          recarga: {
            id: 'r1',
            valorCentavos: 5000,
            confirmadaEm: T0,
            saldoDisponivelCentavos: 9000,
          },
        },
      }),
    ) as unknown;
    expect(recarga).toEqual({
      id: 'ev1',
      tipo: 'carteira.recarga_confirmada',
      criadoEm: T0.toISOString(),
      organizacaoId: 'o1',
      dados: {
        recarga: { id: 'r1', valorCentavos: 5000, confirmadaEm: T0.toISOString() },
        saldoDisponivelCentavos: 9000,
      },
    });
    const teste = JSON.parse(
      serializarCorpoEvento({ ...base, dados: { tipo: 'webhook.teste' } }),
    ) as unknown;
    expect(teste).toMatchObject({
      tipo: 'webhook.teste',
      dados: { mensagem: MENSAGEM_EVENTO_TESTE },
    });
  });
});
