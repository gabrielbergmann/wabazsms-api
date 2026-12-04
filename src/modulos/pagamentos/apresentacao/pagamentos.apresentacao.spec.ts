import { beforeEach, describe, expect, it } from '@jest/globals';
import { PinoLogger } from 'nestjs-pino';
import { assinaturaFalsa } from '../../../../test/falsos/pagamentos';
import { type KitPagamentos, montarPagamentos } from '../../../../test/falsos/pagamentos-kit';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { manifestoWebhook } from '../dominio/assinatura-webhook';
import { organizacaoAtiva } from './mapeadores';
import { MercadoPagoWebhookControlador } from './mercado-pago-webhook.controlador';
import { RecargasControlador } from './recargas.controlador';
import { consultaWebhookEsquema, recargaEsquema } from './recargas.esquemas';

const USUARIO: UsuarioAutenticado = {
  usuarioId: 'u1',
  sessaoId: 's1',
  organizacaoId: 'org-1',
  perfilPlataforma: null,
  segundoFatorVerificado: true,
  emailConfirmado: true,
  cadastroCompleto: true,
  doisFatoresAtivo: false,
  ip: '203.0.113.7',
  requestId: 'req-1',
};

const logger = (): PinoLogger => new PinoLogger({ pinoHttp: { level: 'silent' } });

function controlador(kit: KitPagamentos): RecargasControlador {
  return new RecargasControlador(kit.criar, kit.listar, kit.obter, kit.simular);
}

describe('apresentação das recargas', () => {
  let kit: KitPagamentos;

  beforeEach(() => {
    kit = montarPagamentos();
  });

  it('cria a recarga e devolve o Pix no contrato público (centavos como número)', async () => {
    const resposta = await controlador(kit).criar({ valorCentavos: 5000 }, USUARIO);
    expect(resposta).toMatchObject({
      status: 'PENDENTE',
      valorCentavos: 5000,
      pix: {
        copiaECola: '00020126PIX',
        qrCodeBase64: 'iVBORw0KGgo',
        linkPagamento: 'https://pagamento.exemplo.dev/pix',
      },
      expiraEm: '2026-12-03T12:30:00.000Z',
      confirmadaEm: null,
      simulavel: false,
    });
    expect(kit.gateway.criadas[0]?.valor.centavos).toBe(5000n);
    expect(kit.auditoria.entradas[0]).toMatchObject({ ip: '203.0.113.7', rastreio: 'req-1' });
  });

  it('sem Pix ainda (gateway lento), `pix` é nulo', async () => {
    kit.gateway.respostaCriacao = (cobranca) => ({
      referenciaGateway: `ORD-${cobranca.recargaId}`,
      pagamentoGatewayId: null,
      copiaECola: null,
      qrCodeBase64: null,
      linkPagamento: null,
      expiraEm: null,
      situacao: 'AGUARDANDO',
      situacaoGateway: 'processing/in_process',
    });
    const resposta = await controlador(kit).criar({ valorCentavos: 5000 }, USUARIO);
    expect(resposta.pix).toBeNull();
    expect(resposta.expiraEm).toBeNull();
  });

  it('lista com e sem filtro de status e obtém pelo id', async () => {
    const criada = await controlador(kit).criar({ valorCentavos: 5000 }, USUARIO);
    const todas = await controlador(kit).listar({ pagina: 1, tamanho: 20 }, USUARIO);
    expect(todas).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });
    expect(todas.itens[0]?.id).toBe(criada.id);
    const confirmadas = await controlador(kit).listar(
      { pagina: 1, tamanho: 20, status: 'CONFIRMADA' },
      USUARIO,
    );
    expect(confirmadas.total).toBe(0);
    const obtida = await controlador(kit).obter({ id: criada.id }, USUARIO);
    expect(obtida).toEqual(criada);
  });

  it('simula o pagamento com e sem valor pago (Pix simulado)', async () => {
    kit = montarPagamentos('SIMULADO');
    const criada = await controlador(kit).criar({ valorCentavos: 5000 }, USUARIO);
    await controlador(kit).simular({ id: criada.id }, undefined, USUARIO);
    await controlador(kit).simular({ id: criada.id }, { valorPagoCentavos: 4000 }, USUARIO);
    expect([...kit.pix.pagos.values()]).toEqual([4000n]);
    expect(kit.fila.conciliacoes).toHaveLength(2);
  });

  it('sem organização ativa a sessão não acessa recargas', () => {
    expect(() => organizacaoAtiva({ ...USUARIO, organizacaoId: null })).toThrow(ErroDominio);
  });

  it('o esquema de resposta aceita o que o mapeador produz', async () => {
    const resposta = await controlador(kit).criar({ valorCentavos: 5000 }, USUARIO);
    expect(
      recargaEsquema.safeParse({ ...resposta, id: '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61' }).success,
    ).toBe(true);
  });
});

describe('MercadoPagoWebhookControlador', () => {
  it('lê data.id e type da query, valida a assinatura e responde 200', async () => {
    const kit = montarPagamentos();
    const webhook = new MercadoPagoWebhookControlador(kit.receber, logger());
    const ts = String(kit.relogio.agora().getTime());
    const assinatura = `ts=${ts},v1=${assinaturaFalsa(manifestoWebhook('ORD01ABC', 'req-9', ts))}`;
    expect(
      await webhook.receberNotificacao(
        { 'data.id': 'ORD01ABC', type: 'order' },
        assinatura,
        'req-9',
      ),
    ).toEqual({ recebido: true });
    expect(kit.fila.conciliacoes).toEqual([{ referenciaGateway: 'ORD01ABC', origem: ts }]);
  });

  it('query fora do formato é tratada como vazia (assinatura sem id; ignorada)', async () => {
    const kit = montarPagamentos();
    const webhook = new MercadoPagoWebhookControlador(kit.receber, logger());
    const ts = String(kit.relogio.agora().getTime());
    const assinatura = `ts=${ts},v1=${assinaturaFalsa(manifestoWebhook(undefined, undefined, ts))}`;
    expect(await webhook.receberNotificacao({ type: ['x'] }, assinatura, undefined)).toEqual({
      recebido: true,
    });
    expect(kit.fila.conciliacoes).toHaveLength(0);
    expect(consultaWebhookEsquema.safeParse({ 'data.id': 'ORD1' }).success).toBe(true);
  });

  it('assinatura inválida vira erro de domínio (401 pelo filtro global)', async () => {
    const kit = montarPagamentos();
    const webhook = new MercadoPagoWebhookControlador(kit.receber, logger());
    await expect(
      webhook.receberNotificacao({ 'data.id': 'ORD01ABC', type: 'order' }, undefined, undefined),
    ).rejects.toBeInstanceOf(ErroDominio);
  });
});
