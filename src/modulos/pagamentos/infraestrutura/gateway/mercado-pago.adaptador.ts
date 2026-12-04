import { z } from 'zod';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type {
  CobrancaConsultada,
  CobrancaCriada,
  GatewayPixPorta,
  NovaCobranca,
} from '../../aplicacao/portas/gateway-pix.porta';
import { ErroGatewayPix } from '../../dominio/pagamentos.erros';
import type { SituacaoCobranca } from '../../dominio/situacao-cobranca';
import { centavosParaDecimal, decimalParaDinheiro, situacaoDaOrder } from './valores-mercado-pago';

/** Recorte do logger (o `PinoLogger` atende). */
export interface RegistroMercadoPago {
  info(dados: Record<string, unknown>, mensagem: string): void;
  warn(dados: Record<string, unknown>, mensagem: string): void;
  error(dados: Record<string, unknown>, mensagem: string): void;
}

export interface OpcoesMercadoPago {
  apiUrl: string;
  accessToken: string;
  aplicacaoId: string;
  /** Duração ISO 8601 do Pix (`PT30M`), no pagamento, nunca na order (guia). */
  pixExpiracao: string;
  timeoutMs: number;
}

const pagamento = z.object({
  id: z.string().optional(),
  paid_amount: z.string().optional(),
  date_of_expiration: z.string().optional(),
  payment_method: z
    .object({
      qr_code: z.string().optional(),
      qr_code_base64: z.string().optional(),
      ticket_url: z.string().optional(),
    })
    .optional(),
});

const order = z.object({
  id: z.string().min(1),
  status: z.string(),
  status_detail: z.string().optional(),
  external_reference: z.string().optional(),
  total_paid_amount: z.string().optional(),
  integration_data: z.object({ application_id: z.string().optional() }).optional(),
  transactions: z.object({ payments: z.array(pagamento).optional() }).optional(),
});
type Order = z.infer<typeof order>;

const erroMercadoPago = z.object({
  errors: z.array(z.object({ code: z.string().optional() })).optional(),
});

/** 423 `resource_locked`, 429 e 5xx: tentar de novo mais tarde (guia, tabela de erros). */
function ehTemporario(status: number): boolean {
  return status === 423 || status === 429 || status >= 500;
}

function nomeDoErro(erro: unknown): string {
  if (typeof erro !== 'object' || erro === null || !('name' in erro)) return 'desconhecido';
  return typeof erro.name === 'string' ? erro.name : 'desconhecido';
}

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

function dataOuNulo(texto: string | undefined): Date | null {
  if (texto === undefined) return null;
  const instante = Date.parse(texto);
  return Number.isNaN(instante) ? null : new Date(instante);
}

/**
 * Cliente REST da Orders API do Mercado Pago com `fetch` nativo (spec 004, guia). Nunca
 * registra token, Copia e Cola, QR Code nem e-mail do pagador (RNF07): só operação, status,
 * duração e os códigos de erro da resposta. Nenhum teste chama o Mercado Pago: os testes usam
 * servidor HTTP falso local.
 */
export class MercadoPagoAdaptador implements GatewayPixPorta {
  constructor(
    private readonly opcoes: OpcoesMercadoPago,
    private readonly registro: RegistroMercadoPago,
  ) {}

  async criarCobranca(cobranca: NovaCobranca): Promise<CobrancaCriada> {
    const valor = centavosParaDecimal(cobranca.valor);
    const lida = await this.requisitar('criar', 'POST', '/v1/orders', {
      corpo: {
        type: 'online',
        processing_mode: 'automatic',
        total_amount: valor,
        external_reference: cobranca.recargaId,
        description: cobranca.descricao,
        payer: { email: cobranca.emailPagador },
        transactions: {
          payments: [
            {
              amount: valor,
              payment_method: { id: 'pix', type: 'bank_transfer' },
              expiration_time: this.opcoes.pixExpiracao,
            },
          ],
        },
      },
      chaveIdempotencia: cobranca.recargaId,
    });
    const primeiro = lida.transactions?.payments?.[0];
    const metodo = primeiro?.payment_method;
    return {
      referenciaGateway: lida.id,
      pagamentoGatewayId: primeiro?.id ?? null,
      copiaECola: metodo?.qr_code ?? null,
      qrCodeBase64: metodo?.qr_code_base64 ?? null,
      linkPagamento: metodo?.ticket_url ?? null,
      expiraEm: dataOuNulo(primeiro?.date_of_expiration),
      situacao: this.situacao('criar', lida),
      situacaoGateway: detalheDe(lida),
    };
  }

  async consultarCobranca(referenciaGateway: string): Promise<CobrancaConsultada> {
    const lida = await this.requisitar(
      'consultar',
      'GET',
      `/v1/orders/${encodeURIComponent(referenciaGateway)}`,
    );
    // RF22: order de outra aplicação nunca credita (erro definitivo, sem repetição).
    if (lida.integration_data?.application_id !== this.opcoes.aplicacaoId) {
      this.registro.error(
        { operacao: 'consultar', referenciaGateway },
        'order do mercado pago de outra aplicacao',
      );
      throw new ErroGatewayPix('consultar', false, 'application_id divergente');
    }
    const externa = lida.external_reference;
    return {
      situacao: this.situacao('consultar', lida),
      valorPago: valorPagoDe(lida),
      recargaId: externa === undefined || externa === '' ? null : externa,
      detalhe: detalheDe(lida),
    };
  }

  private situacao(operacao: string, lida: Order): SituacaoCobranca {
    const situacao = situacaoDaOrder(lida.status, lida.status_detail ?? '');
    if (situacao !== null) return situacao;
    this.registro.warn(
      { operacao, referenciaGateway: lida.id, situacaoGateway: detalheDe(lida) },
      'status de order desconhecido tratado como aguardando',
    );
    return 'AGUARDANDO';
  }

  private async requisitar(
    operacao: 'criar' | 'consultar',
    metodo: 'GET' | 'POST',
    caminho: string,
    envio: { corpo?: unknown; chaveIdempotencia?: string } = {},
  ): Promise<Order> {
    const inicio = performance.now();
    const cabecalhos: Record<string, string> = {
      accept: 'application/json',
      authorization: `Bearer ${this.opcoes.accessToken}`,
    };
    if (envio.corpo !== undefined) cabecalhos['content-type'] = 'application/json';
    if (envio.chaveIdempotencia !== undefined) {
      cabecalhos['x-idempotency-key'] = envio.chaveIdempotencia;
    }
    let status: number;
    let texto: string;
    try {
      const resposta = await fetch(new URL(caminho, this.opcoes.apiUrl), {
        method: metodo,
        headers: cabecalhos,
        ...(envio.corpo === undefined ? {} : { body: JSON.stringify(envio.corpo) }),
        signal: AbortSignal.timeout(this.opcoes.timeoutMs),
        redirect: 'error',
      });
      status = resposta.status;
      texto = await resposta.text();
    } catch (erro) {
      const tempoEsgotado = nomeDoErro(erro) === 'TimeoutError';
      this.registro.warn(
        { operacao, duracaoMs: Math.round(performance.now() - inicio), tempoEsgotado },
        'falha de rede na chamada ao mercado pago',
      );
      throw new ErroGatewayPix(operacao, true, tempoEsgotado ? 'tempo esgotado' : 'falha de rede');
    }
    const duracaoMs = Math.round(performance.now() - inicio);
    const json = lerJson(texto);
    if (status !== 200 && status !== 201) {
      const codigos = (erroMercadoPago.safeParse(json).data?.errors ?? []).map(
        (erro) => erro.code ?? 'sem_codigo',
      );
      const temporario = ehTemporario(status);
      const dados = { operacao, status, duracaoMs, codigos };
      if (temporario) this.registro.warn(dados, 'erro temporario do mercado pago');
      else this.registro.error(dados, 'erro do mercado pago');
      throw new ErroGatewayPix(operacao, temporario, `HTTP ${String(status)}`);
    }
    const lida = order.safeParse(json);
    if (!lida.success) {
      this.registro.error(
        { operacao, status, duracaoMs },
        'resposta do mercado pago fora do formato',
      );
      throw new ErroGatewayPix(operacao, false, 'resposta fora do formato');
    }
    this.registro.info({ operacao, status, duracaoMs }, 'chamada ao mercado pago');
    return lida.data;
  }
}

function detalheDe(lida: Order): string {
  return lida.status_detail === undefined ? lida.status : `${lida.status}/${lida.status_detail}`;
}

/** `total_paid_amount` da order; sem ele, o `paid_amount` do pagamento. */
function valorPagoDe(lida: Order): Dinheiro | null {
  return (
    decimalParaDinheiro(lida.total_paid_amount) ??
    decimalParaDinheiro(lida.transactions?.payments?.[0]?.paid_amount)
  );
}
