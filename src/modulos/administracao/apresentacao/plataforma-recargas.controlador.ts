import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { ListarRecargasPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-recargas-plataforma.caso-de-uso';
import { paraPagina, paraRecarga } from './mapeadores';
import {
  type ListarRecargasEntrada,
  listarRecargasEsquema,
  type PaginaRecargasResposta,
  paginaRecargasEsquema,
} from './plataforma.esquemas';
import { ERROS_ACESSO_PLATAFORMA, RespostasErro } from './respostas-erro.decorator';

/** Recargas de todas as organizações (spec 010, RF22), sem os dados do Pix. */
@ApiTags('plataforma')
@Controller('plataforma/recargas')
@ExigePermissao('plataforma:ler')
export class PlataformaRecargasControlador {
  constructor(private readonly listarRecargas: ListarRecargasPlataformaCasoDeUso) {}

  @Get()
  @ApiOperation({ operationId: 'listarRecargasPlataforma', summary: 'Recargas com filtros' })
  @ApiResponse({ status: 200, standardSchema: paginaRecargasEsquema })
  @RespostasErro(
    ERROS_ACESSO_PLATAFORMA,
    'VALIDACAO_ENTRADA_INVALIDA',
    'PLATAFORMA_PERIODO_INVALIDO',
  )
  async listar(
    @Query({ schema: listarRecargasEsquema }) consulta: ListarRecargasEntrada,
  ): Promise<PaginaRecargasResposta> {
    const pagina = await this.listarRecargas.executar({
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.organizacaoId === undefined ? {} : { organizacaoId: consulta.organizacaoId }),
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
      ...(consulta.de === undefined ? {} : { de: consulta.de }),
      ...(consulta.ate === undefined ? {} : { ate: consulta.ate }),
    });
    return paraPagina(pagina, paraRecarga);
  }
}
