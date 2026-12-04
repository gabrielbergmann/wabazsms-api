import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { orderFalsa, RegistroMercadoPagoMemoria } from '../../../../../test/falsos/pagamentos';
import { ServidorHttpFalso } from '../../../../../test/falsos/servidor-http-falso';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroGatewayPix } from '../../dominio/pagamentos.erros';
import { MercadoPagoAdaptador } from './mercado-pago.adaptador';
import { centavosParaDecimal, decimalParaDinheiro, situacaoDaOrder } from './valores-mercado-pago';

const TOKEN = 'TOKEN-DE-TESTE-NAO-REAL';
const COBRANCA = {
  recargaId: '0193a3f2-d000-7000-8000-000000000020',
  valor: Dinheiro.deCentavos(5000n),
  emailPagador: 'pagador@exemplo.dev',
  descricao: 'Recarga WabazSMS',
};

describe('MercadoPagoAdaptador (servidor HTTP falso, nunca o Mercado Pago)', () => {
  const servidor = new ServidorHttpFalso();
  let url: string;
  let registro: RegistroMercadoPagoMemoria;
  let adaptador: MercadoPagoAdaptador;

  beforeAll(async () => {
    url = await servidor.iniciar();
  });

  afterAll(async () => {
    await servidor.parar();
  });

  beforeEach(() => {
    servidor.recebidas.length = 0;
    registro = new RegistroMercadoPagoMemoria();
    adaptador = new MercadoPagoAdaptador(
      {
        apiUrl: url,
        accessToken: TOKEN,
        aplicacaoId: '1234567890',
        pixExpiracao: 'PT30M',
        timeoutMs: 200,
      },
      registro,
    );
  });

  const sensiveis = (): void => {
    const texto = registro.texto();
    for (const segredo of [TOKEN, 'pagador@exemplo.dev', 'segredo', 'ticket']) {
      expect(texto).not.toContain(segredo);
    }
  };

  it('cria a order Pix com idempotência, valor em texto e expiração no pagamento', async () => {
    servidor.rota = () => ({ status: 201, corpo: orderFalsa() });
    const criada = await adaptador.criarCobranca(COBRANCA);
    const [requisicao] = servidor.recebidas;
    expect(requisicao?.metodo).toBe('POST');
    expect(requisicao?.caminho).toBe('/v1/orders');
    expect(requisicao?.cabecalhos.authorization).toBe(`Bearer ${TOKEN}`);
    expect(requisicao?.cabecalhos['x-idempotency-key']).toBe(COBRANCA.recargaId);
    expect(JSON.parse(requisicao?.corpo ?? '{}')).toEqual({
      type: 'online',
      processing_mode: 'automatic',
      total_amount: '50.00',
      external_reference: COBRANCA.recargaId,
      description: 'Recarga WabazSMS',
      payer: { email: 'pagador@exemplo.dev' },
      transactions: {
        payments: [
          {
            amount: '50.00',
            payment_method: { id: 'pix', type: 'bank_transfer' },
            expiration_time: 'PT30M',
          },
        ],
      },
    });
    expect(criada).toEqual({
      referenciaGateway: 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3',
      pagamentoGatewayId: 'PAY01JQ4S4KY8HWQ6NA5PXB65B3D3',
      copiaECola: '00020126580014br.gov.bcb.pix-segredo',
      qrCodeBase64: 'iVBORw0KGgo-segredo',
      linkPagamento: 'https://www.mercadopago.com.br/payments/123/ticket',
      expiraEm: new Date('2026-12-03T15:30:00.000Z'),
      situacao: 'AGUARDANDO',
      situacaoGateway: 'action_required/waiting_transfer',
    });
    expect(registro.linhas).toEqual([
      expect.objectContaining({ nivel: 'info', dados: expect.objectContaining({ status: 201 }) }),
    ]);
    sensiveis();
  });

  it('order em processing sem dados do Pix volta com campos nulos', async () => {
    servidor.rota = () => ({
      status: 201,
      corpo: { id: 'ORD02', status: 'processing', transactions: { payments: [{}] } },
    });
    const criada = await adaptador.criarCobranca(COBRANCA);
    expect(criada).toMatchObject({
      referenciaGateway: 'ORD02',
      pagamentoGatewayId: null,
      copiaECola: null,
      expiraEm: null,
      situacao: 'AGUARDANDO',
      situacaoGateway: 'processing',
    });
    servidor.rota = () => ({
      status: 200,
      corpo: {
        id: 'ORD03',
        status: 'created',
        transactions: { payments: [{ date_of_expiration: 'x' }] },
      },
    });
    expect((await adaptador.criarCobranca(COBRANCA)).expiraEm).toBeNull();
    servidor.rota = () => ({ status: 201, corpo: { id: 'ORD04', status: 'created' } });
    expect((await adaptador.criarCobranca(COBRANCA)).pagamentoGatewayId).toBeNull();
  });

  it('5xx, 423 e 429 são temporários; 4xx é definitivo; só os códigos de erro vão ao log', async () => {
    const casos: [number, boolean][] = [
      [500, true],
      [423, true],
      [429, true],
      [400, false],
      [401, false],
      [409, false],
    ];
    for (const [status, temporario] of casos) {
      servidor.rota = () => ({
        status,
        corpo: { errors: [{ code: 'codigo_x', message: `segredo ${TOKEN}` }, {}] },
      });
      const erro = await adaptador.criarCobranca(COBRANCA).catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ErroGatewayPix);
      expect(erro).toMatchObject({ temporario, detalhe: `HTTP ${String(status)}` });
    }
    expect(registro.linhas.map((linha) => linha.nivel)).toEqual([
      'warn',
      'warn',
      'warn',
      'error',
      'error',
      'error',
    ]);
    expect(registro.linhas[0]?.dados).toMatchObject({ codigos: ['codigo_x', 'sem_codigo'] });
    servidor.rota = () => ({ status: 502, corpo: 'nao e json' });
    await expect(adaptador.criarCobranca(COBRANCA)).rejects.toMatchObject({ temporario: true });
    sensiveis();
  });

  it('tempo esgotado e falha de rede são temporários', async () => {
    servidor.rota = () => ({ status: 201, corpo: orderFalsa(), atrasoMs: 1000 });
    await expect(adaptador.criarCobranca(COBRANCA)).rejects.toMatchObject({
      temporario: true,
      detalhe: 'tempo esgotado',
    });
    const semServidor = new MercadoPagoAdaptador(
      {
        apiUrl: 'http://127.0.0.1:1',
        accessToken: TOKEN,
        aplicacaoId: '1',
        pixExpiracao: 'PT30M',
        timeoutMs: 500,
      },
      registro,
    );
    await expect(semServidor.consultarCobranca('ORD01')).rejects.toMatchObject({
      temporario: true,
      detalhe: 'falha de rede',
    });
  });

  it('resposta 2xx fora do formato é erro definitivo', async () => {
    servidor.rota = () => ({ status: 200, corpo: { sem: 'id' } });
    await expect(adaptador.consultarCobranca('ORD01')).rejects.toMatchObject({
      temporario: false,
      detalhe: 'resposta fora do formato',
    });
  });

  it('consulta a order paga com valor, external_reference e detalhe', async () => {
    servidor.rota = () => ({
      status: 200,
      corpo: orderFalsa({
        status: 'processed',
        status_detail: 'accredited',
        total_paid_amount: '50.00',
      }),
    });
    const consulta = await adaptador.consultarCobranca('ORD01JQ4S4KY8HWQ6NA5PXB65B3D3');
    expect(servidor.recebidas[0]?.caminho).toBe('/v1/orders/ORD01JQ4S4KY8HWQ6NA5PXB65B3D3');
    expect(servidor.recebidas[0]?.metodo).toBe('GET');
    expect(servidor.recebidas[0]?.cabecalhos['x-idempotency-key']).toBeUndefined();
    expect(consulta).toEqual({
      situacao: 'PAGA',
      valorPago: Dinheiro.deCentavos(5000n),
      recargaId: '0193a3f2-d000-7000-8000-000000000020',
      detalhe: 'processed/accredited',
    });
    sensiveis();
  });

  it('valor pago do pagamento quando a order não traz o total; sem external_reference vira nulo', async () => {
    const pagamentos = { payments: [{ paid_amount: '49.9' }] };
    servidor.rota = () => ({
      status: 200,
      corpo: orderFalsa({
        status: 'processed',
        status_detail: 'accredited',
        external_reference: '',
        transactions: pagamentos,
      }),
    });
    expect(await adaptador.consultarCobranca('ORD01')).toMatchObject({
      valorPago: Dinheiro.deCentavos(4990n),
      recargaId: null,
    });
    servidor.rota = () => ({
      status: 200,
      corpo: orderFalsa({ external_reference: undefined, transactions: undefined }),
    });
    expect(await adaptador.consultarCobranca('ORD01')).toMatchObject({
      valorPago: null,
      recargaId: null,
    });
  });

  it('RF22: order de outra aplicação é recusada com log de erro', async () => {
    servidor.rota = () => ({
      status: 200,
      corpo: orderFalsa({ integration_data: { application_id: '999' } }),
    });
    await expect(adaptador.consultarCobranca('ORD01')).rejects.toMatchObject({
      temporario: false,
      detalhe: 'application_id divergente',
    });
    expect(registro.linhas.at(-1)).toMatchObject({ nivel: 'error' });
    servidor.rota = () => ({ status: 200, corpo: orderFalsa({ integration_data: undefined }) });
    await expect(adaptador.consultarCobranca('ORD01')).rejects.toBeInstanceOf(ErroGatewayPix);
  });

  it('status desconhecido vira AGUARDANDO com warn (não credita)', async () => {
    servidor.rota = () => ({
      status: 200,
      corpo: orderFalsa({ status: 'novo_status', status_detail: undefined }),
    });
    expect((await adaptador.consultarCobranca('ORD01')).situacao).toBe('AGUARDANDO');
    expect(registro.linhas.at(-1)).toMatchObject({
      nivel: 'warn',
      dados: { situacaoGateway: 'novo_status' },
    });
  });
});

describe('valores do Mercado Pago', () => {
  it('centavos para texto decimal sem ponto flutuante', () => {
    expect(centavosParaDecimal(Dinheiro.deCentavos(1000n))).toBe('10.00');
    expect(centavosParaDecimal(Dinheiro.deCentavos(200_000n))).toBe('2000.00');
    expect(centavosParaDecimal(Dinheiro.deCentavos(5n))).toBe('0.05');
    expect(() => centavosParaDecimal(Dinheiro.deCentavos(-1n))).toThrow(RangeError);
  });

  it('texto decimal para dinheiro', () => {
    expect(decimalParaDinheiro('50')?.centavos).toBe(5000n);
    expect(decimalParaDinheiro(' 50.5 ')?.centavos).toBe(5050n);
    expect(decimalParaDinheiro('0.05')?.centavos).toBe(5n);
    for (const texto of [undefined, '', '50,00', '-1', '1.234', 'abc']) {
      expect(decimalParaDinheiro(texto)).toBeNull();
    }
  });

  it('mapa de status da order (spec 004)', () => {
    const casos: [string, string, string | null][] = [
      ['processed', 'accredited', 'PAGA'],
      ['processed', 'partially_refunded', 'ESTORNADA'],
      ['processed', 'outro', null],
      ['action_required', 'waiting_transfer', 'AGUARDANDO'],
      ['processing', '', 'AGUARDANDO'],
      ['created', '', 'AGUARDANDO'],
      ['expired', 'expired', 'EXPIRADA'],
      ['canceled', 'canceled', 'CANCELADA'],
      ['failed', 'expired', 'EXPIRADA'],
      ['failed', 'rejected', 'FALHOU'],
      ['refunded', 'refunded', 'ESTORNADA'],
      ['charged_back', 'charged_back', 'CONTESTADA'],
      ['outro', '', null],
    ];
    for (const [status, detalhe, esperado] of casos) {
      expect(situacaoDaOrder(status, detalhe)).toBe(esperado);
    }
  });
});
