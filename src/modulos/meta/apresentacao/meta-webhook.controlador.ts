import {
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { Publica } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { ReceberWebhookMetaCasoDeUso } from '../aplicacao/casos-de-uso/receber-webhook-meta.caso-de-uso';
import { VerificarWebhookMetaCasoDeUso } from '../aplicacao/casos-de-uso/verificar-webhook-meta.caso-de-uso';
import { verificacaoWebhookEsquema } from './meta.esquemas';

/**
 * Webhook da Meta (RF25 a RF27). Público, sem cookie (fora da guarda de `Origin`) e fora do
 * OpenAPI. A entrega só confere a assinatura sobre o corpo bruto e enfileira (RNF02).
 */
@Publica()
@ApiExcludeController()
@Controller('webhooks/meta')
export class MetaWebhookControlador {
  constructor(
    private readonly verificar: VerificarWebhookMetaCasoDeUso,
    private readonly receber: ReceberWebhookMetaCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MetaWebhookControlador.name);
  }

  @Get()
  @Header('content-type', 'text/plain; charset=utf-8')
  verificarAssinatura(@Query() consulta: unknown): string {
    const lida = verificacaoWebhookEsquema.safeParse(consulta);
    const dados = lida.success ? lida.data : {};
    return this.verificar.executar({
      modo: dados['hub.mode'],
      token: dados['hub.verify_token'],
      desafio: dados['hub.challenge'],
    });
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async receberEntrega(
    @Req() requisicao: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') assinatura: string | undefined,
  ): Promise<{ recebido: true }> {
    const resultado = await this.receber.executar({
      corpoBruto: requisicao.rawBody ?? null,
      cabecalhoAssinatura: assinatura,
      corpo: requisicao.body as unknown,
    });
    this.logger.info({ resultado }, 'webhook da meta recebido');
    return { recebido: true };
  }
}
