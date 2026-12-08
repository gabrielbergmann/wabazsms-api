import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ConsultarPrecosPublicosCasoDeUso } from '../aplicacao/casos-de-uso/consultar-precos-publicos.caso-de-uso';
import type { PrecoPublico } from '../aplicacao/contratos-publicos';
import { AutenticacaoChaveApi } from './autenticacao-chave-api.decorator';
import { precosPublicosEsquema } from './integracoes.esquemas';
import { ERROS_AUTENTICACAO_CHAVE, RespostasErro } from './respostas-erro.decorator';

/** Preço e disponibilidade por nível (spec 009, RF14): qualquer chave válida, sem escopo. */
@ApiTags('API pública')
@Controller('publica/precos')
@AutenticacaoChaveApi()
export class PublicaPrecosControlador {
  constructor(private readonly consultarPrecos: ConsultarPrecosPublicosCasoDeUso) {}

  @Get()
  @ApiOperation({
    operationId: 'consultarPrecosPublicos',
    summary: 'Preço e disponibilidade por nível',
  })
  @ApiResponse({ status: 200, standardSchema: precosPublicosEsquema })
  @RespostasErro(ERROS_AUTENTICACAO_CHAVE)
  async consultar(): Promise<{ itens: PrecoPublico[] }> {
    return this.consultarPrecos.executar();
  }
}
