import { Controller, Headers, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { PinoLogger } from 'nestjs-pino';
import { Publica } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { ReceberNotificacaoMercadoPagoCasoDeUso } from '../aplicacao/casos-de-uso/receber-notificacao-mercado-pago.caso-de-uso';
import { consultaWebhookEsquema } from './recargas.esquemas';

/**
 * Webhook do Mercado Pago (RF21, fluxo 3). Público, sem cookie (fora da guarda de `Origin`) e
 * fora do OpenAPI. Só valida a assinatura e enfileira: responde em milissegundos (RNF04).
 */
@Publica()
@ApiExcludeController()
@Controller('webhooks/mercado-pago')
export class MercadoPagoWebhookControlador {
  constructor(
    private readonly receber: ReceberNotificacaoMercadoPagoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MercadoPagoWebhookControlador.name);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async receberNotificacao(
    @Query() consulta: unknown,
    @Headers('x-signature') assinatura: string | undefined,
    @Headers('x-request-id') requestId: string | undefined,
  ): Promise<{ recebido: true }> {
    const lida = consultaWebhookEsquema.safeParse(consulta);
    const dados = lida.success ? lida.data : {};
    const resultado = await this.receber.executar({
      assinatura,
      requestId,
      dataId: dados['data.id'],
      tipo: dados.type,
    });
    this.logger.info({ tipo: dados.type, resultado }, 'notificacao do mercado pago recebida');
    return { recebido: true };
  }
}
