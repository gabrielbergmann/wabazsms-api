import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { getQueueToken } from '@nestjs/bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Job, Queue } from 'bullmq';
import { orderFalsa, RegistroMercadoPagoMemoria } from '../../../test/falsos/pagamentos';
import { ServidorHttpFalso } from '../../../test/falsos/servidor-http-falso';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { http } from '../../../test/integracao/http';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { AceitarTermosCasoDeUso } from '../carteira/aplicacao/casos-de-uso/aceitar-termos.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { OPCOES_CARTEIRA, type OpcoesCarteira } from '../carteira/aplicacao/opcoes-carteira';
import { CriarRecargaCasoDeUso } from './aplicacao/casos-de-uso/criar-recarga.caso-de-uso';
import { OPCOES_PAGAMENTOS } from './aplicacao/opcoes-pagamentos';
import { GATEWAY_PIX } from './aplicacao/portas/gateway-pix.porta';
import { VALIDADOR_ASSINATURA_MERCADO_PAGO } from './aplicacao/portas/validador-assinatura.porta';
import { manifestoWebhook } from './dominio/assinatura-webhook';
import { RecargaConfirmadaEvento } from './dominio/pagamentos.eventos';
import { FILA_PAGAMENTOS_CONCILIACAO } from './infraestrutura/filas/filas-pagamentos';
import {
  AgendadorRotinasPagamentos,
  PagamentosProcessador,
} from './infraestrutura/filas/pagamentos.processador';
import { MercadoPagoAdaptador } from './infraestrutura/gateway/mercado-pago.adaptador';
import { ValidadorAssinaturaMercadoPagoCripto } from './infraestrutura/seguranca/validador-assinatura-mercado-pago.cripto';

const TOKEN = 'TOKEN-DE-TESTE-NAO-REAL';
const SEGREDO_WEBHOOK = 'segredo-webhook-de-teste';
const APLICACAO_ID = '1234567890';

/**
 * Recarga Pix ponta a ponta contra PostgreSQL e Redis reais e um Mercado Pago FALSO local
 * (spec 004): cria a order, recebe o webhook assinado, concilia pela fila e credita uma vez
 * só. Nunca chama o Mercado Pago. Escrito sem Docker disponível: roda com
 * `pnpm test:integration`.
 */
describe('pagamentos (integração com PostgreSQL, Redis e Mercado Pago falso)', () => {
  const mercadoPago = new ServidorHttpFalso();
  const registro = new RegistroMercadoPagoMemoria();
  const confirmadas: RecargaConfirmadaEvento[] = [];
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let fila: Queue;
  let organizacaoId: string;
  let usuarioId: string;
  /** Situação que o servidor falso devolve na consulta da order. */
  let consulta: Record<string, unknown> = {};

  beforeAll(async () => {
    const url = await mercadoPago.iniciar();
    mercadoPago.rota = (requisicao) => {
      if (requisicao.metodo === 'POST') {
        const corpo = JSON.parse(requisicao.corpo) as { external_reference: string };
        return { status: 201, corpo: orderFalsa({ external_reference: corpo.external_reference }) };
      }
      return { status: 200, corpo: orderFalsa(consulta) };
    };
    app = await criarAplicacao(
      [],
      [
        {
          provide: GATEWAY_PIX,
          useValue: new MercadoPagoAdaptador(
            {
              apiUrl: url,
              accessToken: TOKEN,
              aplicacaoId: APLICACAO_ID,
              pixExpiracao: 'PT30M',
              timeoutMs: 2000,
            },
            registro,
          ),
        },
        {
          provide: OPCOES_PAGAMENTOS,
          useValue: { adaptador: 'MERCADO_PAGO', webhookToleranciaSegundos: 300 },
        },
        {
          provide: VALIDADOR_ASSINATURA_MERCADO_PAGO,
          useValue: new ValidadorAssinaturaMercadoPagoCripto(SEGREDO_WEBHOOK),
        },
        // A varredura é chamada pelo teste, não pelo Job Scheduler.
        { provide: AgendadorRotinasPagamentos, useValue: {} },
      ],
    );
    // Worker parado: os jobs ficam na fila para o teste executar à mão.
    await pararWorker(app.get(PagamentosProcessador));
    prisma = app.get(PrismaServico);
    fila = app.get<Queue>(getQueueToken(FILA_PAGAMENTOS_CONCILIACAO));
    app.get(EventEmitter2).on(RecargaConfirmadaEvento.NOME, (evento: RecargaConfirmadaEvento) => {
      confirmadas.push(evento);
    });
  });

  afterAll(async () => {
    await app.close();
    await mercadoPago.parar();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await fila.obliterate({ force: true });
    mercadoPago.recebidas.length = 0;
    registro.linhas.length = 0;
    confirmadas.length = 0;
    const agora = new Date();
    usuarioId = randomUUID();
    organizacaoId = randomUUID();
    await prisma.usuario.create({
      data: {
        id: usuarioId,
        nome: 'Ana',
        email: `ana-${usuarioId}@exemplo.com.br`,
        status: 'ATIVO',
        emailConfirmadoEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.organizacao.create({
      data: {
        id: organizacaoId,
        nome: 'Loja Exemplo',
        documentoTipo: 'CNPJ',
        documentoNumero: '11444777000161',
        emailContato: 'contato@exemplo.com.br',
        status: 'ATIVA',
        criadaPorUsuarioId: usuarioId,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await app.get(AceitarTermosCasoDeUso).executar({
      usuarioId,
      organizacaoId,
      versao: app.get<OpcoesCarteira>(OPCOES_CARTEIRA).termosVersaoAtual,
      ip: null,
    });
  });

  function assinatura(dataId: string, requestId: string): string {
    const ts = String(Date.now());
    const hmac = createHmac('sha256', SEGREDO_WEBHOOK)
      .update(manifestoWebhook(dataId, requestId, ts))
      .digest('hex');
    return `ts=${ts},v1=${hmac}`;
  }

  async function notificar(dataId: string, requestId = randomUUID()): Promise<number> {
    const resposta = await http(app)
      .post(`/v1/webhooks/mercado-pago?data.id=${dataId}&type=order`)
      .set('x-signature', assinatura(dataId, requestId))
      .set('x-request-id', requestId)
      .send({ action: 'order.processed', data: { id: dataId } });
    return resposta.status;
  }

  /** Executa à mão os jobs que estão esperando (worker pausado). */
  async function processarFila(): Promise<string[]> {
    const jobs: Job[] = await fila.getJobs(['waiting', 'delayed'], 0, -1);
    const processador = app.get(PagamentosProcessador);
    const resultados: string[] = [];
    for (const job of jobs) resultados.push(await processador.process(job));
    await fila.obliterate({ force: true });
    return resultados;
  }

  it('cria a order, recebe o webhook, concilia e credita uma vez só', async () => {
    const recarga = await app.get(CriarRecargaCasoDeUso).executar({
      organizacaoId,
      usuarioId,
      valor: Dinheiro.deCentavos(5000n),
    });
    expect(recarga.status).toBe('PENDENTE');
    const referencia = recarga.referenciaGateway ?? '';
    expect(referencia).not.toBe('');

    consulta = {
      status: 'processed',
      status_detail: 'accredited',
      total_paid_amount: '50.00',
      external_reference: recarga.id,
    };
    expect(await notificar(referencia)).toBe(200);
    expect(await processarFila()).toEqual(['CONFIRMADA']);

    // Notificação repetida (outro ts) não credita de novo (RF23).
    expect(await notificar(referencia)).toBe(200);
    expect(await processarFila()).toEqual(['SEM_MUDANCA']);

    const saldo = await app.get(ConsultarSaldoCasoDeUso).executar({ organizacaoId });
    expect(saldo.saldoDisponivel.centavos).toBe(5000n);
    expect(await prisma.lancamento.count({ where: { referenciaId: recarga.id } })).toBe(1);
    const gravada = await prisma.recarga.findUniqueOrThrow({ where: { id: recarga.id } });
    expect(gravada.status).toBe('CONFIRMADA');
    expect(confirmadas).toHaveLength(1);
    expect(await prisma.auditoria.count({ where: { acao: 'carteira.recarga_confirmada' } })).toBe(
      1,
    );

    // RNF07: nada sensível no log do adaptador.
    const texto = registro.texto();
    for (const segredo of [TOKEN, 'segredo', 'ticket', usuarioId]) {
      expect(texto).not.toContain(segredo);
    }
  });

  it('valor pago divergente vai para análise e não credita', async () => {
    const recarga = await app.get(CriarRecargaCasoDeUso).executar({
      organizacaoId,
      usuarioId,
      valor: Dinheiro.deCentavos(5000n),
    });
    consulta = {
      status: 'processed',
      status_detail: 'accredited',
      total_paid_amount: '40.00',
      external_reference: recarga.id,
    };
    expect(await notificar(recarga.referenciaGateway ?? '')).toBe(200);
    expect(await processarFila()).toEqual(['EM_ANALISE']);
    const saldo = await app.get(ConsultarSaldoCasoDeUso).executar({ organizacaoId });
    expect(saldo.saldoDisponivel.centavos).toBe(0n);
  });

  it('assinatura inválida responde 401 e não enfileira nada', async () => {
    const resposta = await http(app)
      .post('/v1/webhooks/mercado-pago?data.id=ORD01ABC&type=order')
      .set('x-signature', `ts=${String(Date.now())},v1=${'0'.repeat(64)}`)
      .set('x-request-id', 'req-1')
      .send({});
    expect(resposta.status).toBe(401);
    expect(await fila.count()).toBe(0);
  });
});
