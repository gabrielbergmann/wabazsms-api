import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { ConsultarPrecosCasoDeUso } from '../aplicacao/casos-de-uso/consultar-precos.caso-de-uso';
import { type PrecosResposta, precosEsquema } from './pedidos.esquemas';

/** Preço e disponibilidade de cada nível (RF01, RF02). */
@ApiTags('pedidos')
@Controller('precos')
export class PrecosControlador {
  constructor(private readonly consultarPrecos: ConsultarPrecosCasoDeUso) {}

  @Get()
  @ExigePermissao('pedidos:ler')
  @ApiOperation({ operationId: 'consultarPrecos', summary: 'Preço e disponibilidade por nível' })
  @ApiResponse({ status: 200, standardSchema: precosEsquema })
  async consultar(): Promise<PrecosResposta> {
    return this.consultarPrecos.executar();
  }
}
