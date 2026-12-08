import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ConsultarSaldoPublicoCasoDeUso } from '../aplicacao/casos-de-uso/consultar-saldo-publico.caso-de-uso';
import type { AutorChaveApi, SaldoPublico } from '../aplicacao/contratos-publicos';
import { AutenticacaoChaveApi } from './autenticacao-chave-api.decorator';
import { ChaveApiAtual } from './chave-api-atual.decorator';
import { EscoposChaveApi } from './escopos-chave-api.decorator';
import { saldoPublicoEsquema } from './integracoes.esquemas';
import { ERROS_AUTENTICACAO_CHAVE, RespostasErro } from './respostas-erro.decorator';

/** Saldo da carteira pela API pública (spec 009, RF14; mesmos campos da 004). */
@ApiTags('API pública')
@Controller('publica/carteira')
@AutenticacaoChaveApi()
export class PublicaCarteiraControlador {
  constructor(private readonly consultarSaldo: ConsultarSaldoPublicoCasoDeUso) {}

  @Get('saldo')
  @EscoposChaveApi('CARTEIRA_LER')
  @ApiOperation({ operationId: 'consultarSaldoPublico', summary: 'Saldo disponível e reservado' })
  @ApiResponse({ status: 200, standardSchema: saldoPublicoEsquema })
  @RespostasErro(ERROS_AUTENTICACAO_CHAVE)
  async saldo(@ChaveApiAtual() autor: AutorChaveApi): Promise<SaldoPublico> {
    return this.consultarSaldo.executar({ organizacaoId: autor.organizacaoId });
  }
}
