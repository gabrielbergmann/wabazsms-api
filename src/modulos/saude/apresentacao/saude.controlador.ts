import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Publica } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { VerificarSaudeCasoDeUso } from '../aplicacao/verificar-saude.caso-de-uso';
import { type SaudeResposta, saudeRespostaEsquema } from './saude.esquema';

@ApiTags('saude')
@Controller('saude')
@Publica()
export class SaudeControlador {
  constructor(private readonly verificarSaude: VerificarSaudeCasoDeUso) {}

  @Get()
  @ApiOperation({ operationId: 'verificarSaude', summary: 'Verifica banco e Redis (público)' })
  @ApiResponse({ status: 200, description: 'Tudo ok', standardSchema: saudeRespostaEsquema })
  @ApiResponse({
    status: 503,
    description: 'Alguma dependência falhou',
    standardSchema: saudeRespostaEsquema,
  })
  async verificar(@Res() res: Response): Promise<void> {
    // Resposta manual: o status (200 ou 503) depende do resultado, e o Nest sobrescreveria o
    // status definido com `passthrough`.
    const relatorio: SaudeResposta = await this.verificarSaude.executar();
    res
      .status(relatorio.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
      .setHeader('Cache-Control', 'no-store')
      .json(relatorio);
  }
}
