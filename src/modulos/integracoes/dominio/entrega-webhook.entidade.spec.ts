import { describe, expect, it } from '@jest/globals';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import {
  ERRO_TENTATIVA_MAXIMO,
  EntregaWebhook,
  ehRespostaDeSucesso,
  resumirErro,
} from './entrega-webhook.entidade';

const T0 = new Date('2026-12-07T12:00:00Z');
const T1 = new Date('2026-12-07T12:00:30Z');

function nova(): EntregaWebhook {
  return EntregaWebhook.criar({
    id: 'e1',
    organizacaoId: 'o1',
    webhookId: 'w1',
    eventoId: 'ev1',
    eventoOrigem: 'pedido.expirado:p1:2026-12-07T12:00:00.000Z',
    tipoEvento: 'pedido.expirado',
    corpo: '{"id":"ev1"}',
    agora: T0,
  });
}

function tentar(entrega: EntregaWebhook, statusHttp: number | null, ultimaDoCiclo = false) {
  return entrega.registrarTentativa({
    tentativaId: `t${entrega.proximaTentativa()}`,
    resultado: { statusHttp, duracaoMs: 12.6, erro: statusHttp === null ? 'timeout' : null },
    iniciadaEm: T0,
    ultimaDoCiclo,
    agora: T1,
  });
}

describe('EntregaWebhook', () => {
  it('nasce pendente com o corpo e o evento', () => {
    const entrega = nova();
    expect(entrega.estaPendente()).toBe(true);
    expect(entrega.id).toBe('e1');
    expect(entrega.organizacaoId).toBe('o1');
    expect(entrega.webhookId).toBe('w1');
    expect(entrega.eventoId).toBe('ev1');
    expect(entrega.eventoOrigem).toBe('pedido.expirado:p1:2026-12-07T12:00:00.000Z');
    expect(entrega.tipoEvento).toBe('pedido.expirado');
    expect(entrega.corpo).toBe('{"id":"ev1"}');
    expect(entrega.status).toBe('PENDENTE');
    expect(entrega.reenvios).toBe(0);
    expect(entrega.proximaTentativa()).toBe(1);
  });

  it('2xx entrega; outras respostas repetem e a última do ciclo falha (RF22, RF23)', () => {
    const entrega = nova();
    const primeira = tentar(entrega, 302);
    expect(primeira.desfecho).toBe('REPETIR');
    expect(primeira.tentativa).toEqual({
      id: 't1',
      entregaId: 'e1',
      numero: 1,
      statusHttp: 302,
      duracaoMs: 13,
      erro: 'resposta sem sucesso',
      iniciadaEm: T0,
    });
    expect(tentar(entrega, null).tentativa.erro).toBe('timeout');
    const ultima = tentar(entrega, 500, true);
    expect(ultima.desfecho).toBe('FALHOU');
    expect(ultima.tentativa.numero).toBe(3);
    expect(entrega.status).toBe('FALHOU');

    expect(entrega.reenviar(T1)).toBe(1);
    expect(entrega.estaPendente()).toBe(true);
    const sucesso = tentar(entrega, 204);
    expect(sucesso.desfecho).toBe('ENTREGUE');
    expect(sucesso.tentativa).toMatchObject({ numero: 4, erro: null });
    expect(entrega.paraProps()).toMatchObject({
      status: 'ENTREGUE',
      tentativas: 4,
      reenvios: 1,
      ultimoStatusHttp: 204,
      ultimoErro: null,
      entregueEm: T1,
    });
  });

  it('não reenvia entrega pendente', () => {
    const entrega = nova();
    let codigo = '';
    try {
      entrega.reenviar(T1);
    } catch (erro) {
      if (erro instanceof ErroDominio) codigo = erro.codigo;
    }
    expect(codigo).toBe('WEBHOOK_ENTREGA_EM_ANDAMENTO');
  });

  it('falha sem enviar quando o webhook está inativo', () => {
    const entrega = nova();
    entrega.falharSemEnviar('webhook inativo', T1);
    expect(entrega.paraProps()).toMatchObject({ status: 'FALHOU', ultimoErro: 'webhook inativo' });
    const restaurada = EntregaWebhook.restaurar(entrega.paraProps());
    expect(restaurada.paraProps()).toEqual(entrega.paraProps());
  });

  it('resume erro em até 300 caracteres e só 2xx é sucesso', () => {
    expect(resumirErro('curto')).toBe('curto');
    const longo = resumirErro('x'.repeat(500));
    expect(longo).toHaveLength(ERRO_TENTATIVA_MAXIMO);
    expect(longo.endsWith('…')).toBe(true);
    expect(ehRespostaDeSucesso(200)).toBe(true);
    expect(ehRespostaDeSucesso(299)).toBe(true);
    expect(ehRespostaDeSucesso(199)).toBe(false);
    expect(ehRespostaDeSucesso(300)).toBe(false);
    expect(ehRespostaDeSucesso(null)).toBe(false);
  });
});
