import { Controller, Headers, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { Publica } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { ReceberWebhookChipSmsCasoDeUso } from '../aplicacao/casos-de-uso/receber-webhook-chipsms.caso-de-uso';
import { ReceberWebhookOnlineSimCasoDeUso } from '../aplicacao/casos-de-uso/receber-webhook-onlinesim.caso-de-uso';

const eventoChipSms = z.object({
  event: z.string(),
  data: z.object({ compraId: z.union([z.string(), z.number()]) }),
});
const avisoOnlineSim = z.object({
  webhook_type: z.string(),
  operation_id: z.union([z.string(), z.number()]),
});

/**
 * Webhooks recebidos dos fornecedores (fluxos 7 e 8). Públicos (`@Publica()`, sem sessão) e
 * sem cookie, portanto fora da guarda de `Origin`. Fora do OpenAPI: não é contrato com o app
 * nem com clientes.
 */
@Publica()
@ApiExcludeController()
@Controller('webhooks/provedores')
export class WebhooksProvedoresControlador {
  constructor(
    private readonly chipSms: ReceberWebhookChipSmsCasoDeUso,
    private readonly onlineSim: ReceberWebhookOnlineSimCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(WebhooksProvedoresControlador.name);
  }

  @Post('chipsms')
  @HttpCode(HttpStatus.OK)
  async receberChipSms(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-chipsms-timestamp') timestamp: string | undefined,
    @Headers('x-chipsms-signature') assinatura: string | undefined,
    @Headers('x-chipsms-delivery') entrega: string | undefined,
  ): Promise<{ recebido: true }> {
    const corpo = eventoChipSms.safeParse(req.body);
    const resultado = await this.chipSms.executar({
      corpoBruto: req.rawBody ?? null,
      timestamp,
      assinatura,
      entrega,
      evento: corpo.success
        ? { tipo: corpo.data.event, compraId: String(corpo.data.data.compraId) }
        : null,
    });
    this.registrar('CHIPSMS', resultado);
    return { recebido: true };
  }

  @Post('onlinesim/:token')
  @HttpCode(HttpStatus.OK)
  async receberOnlineSim(
    @Param('token') token: string,
    @Req() req: Request,
  ): Promise<{ recebido: true }> {
    const corpo = avisoOnlineSim.safeParse(req.body);
    const resultado = await this.onlineSim.executar({
      token,
      aviso: corpo.success
        ? { tipo: corpo.data.webhook_type, operacaoId: String(corpo.data.operation_id) }
        : null,
    });
    this.registrar('ONLINESIM', resultado);
    return { recebido: true };
  }

  private registrar(provedor: string, resultado: string): void {
    if (resultado === 'DESCONHECIDA') {
      this.logger.warn({ provedor }, 'webhook de operacao desconhecida');
    } else {
      this.logger.info({ provedor, resultado }, 'webhook de provedor recebido');
    }
  }
}
