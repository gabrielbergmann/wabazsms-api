import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { ListarAuditoriaPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-auditoria-plataforma.caso-de-uso';
import { paraPagina, paraRegistroAuditoria } from './mapeadores';
import {
  type ListarAuditoriaEntrada,
  listarAuditoriaEsquema,
  type PaginaAuditoriaResposta,
  paginaAuditoriaEsquema,
} from './plataforma.esquemas';
import { ERROS_ACESSO_PLATAFORMA, RespostasErro } from './respostas-erro.decorator';

/** Trilha de auditoria de toda a plataforma (spec 010, RF24), mais recentes primeiro. */
@ApiTags('plataforma')
@Controller('plataforma/auditoria')
@ExigePermissao('plataforma:ler')
export class PlataformaAuditoriaControlador {
  constructor(private readonly listarAuditoria: ListarAuditoriaPlataformaCasoDeUso) {}

  @Get()
  @ApiOperation({ operationId: 'listarAuditoriaPlataforma', summary: 'Registros com filtros' })
  @ApiResponse({ status: 200, standardSchema: paginaAuditoriaEsquema })
  @RespostasErro(
    ERROS_ACESSO_PLATAFORMA,
    'VALIDACAO_ENTRADA_INVALIDA',
    'PLATAFORMA_PERIODO_INVALIDO',
  )
  async listar(
    @Query({ schema: listarAuditoriaEsquema }) consulta: ListarAuditoriaEntrada,
  ): Promise<PaginaAuditoriaResposta> {
    const pagina = await this.listarAuditoria.executar({
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.acao === undefined ? {} : { acao: consulta.acao }),
      ...(consulta.organizacaoId === undefined ? {} : { organizacaoId: consulta.organizacaoId }),
      ...(consulta.atorId === undefined ? {} : { atorId: consulta.atorId }),
      ...(consulta.recursoTipo === undefined ? {} : { recursoTipo: consulta.recursoTipo }),
      ...(consulta.recursoId === undefined ? {} : { recursoId: consulta.recursoId }),
      ...(consulta.de === undefined ? {} : { de: consulta.de }),
      ...(consulta.ate === undefined ? {} : { ate: consulta.ate }),
    });
    return paraPagina(pagina, paraRegistroAuditoria);
  }
}
