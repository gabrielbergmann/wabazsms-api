import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { ListarLandingsPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-landings-plataforma.caso-de-uso';
import { ObterLandingPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/obter-landing-plataforma.caso-de-uso';
import { RetirarLandingPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/retirar-landing-plataforma.caso-de-uso';
import { atorDaRequisicao, paraLandingDetalhe, paraLandingResumo, paraPagina } from './mapeadores';
import {
  type IdEntrada,
  idEsquema,
  type LandingDetalheResposta,
  type ListarLandingsEntrada,
  landingDetalheEsquema,
  listarLandingsEsquema,
  type MotivoEntrada,
  motivoEsquema,
  type PaginaLandingsResposta,
  paginaLandingsEsquema,
} from './plataforma.esquemas';
import {
  ERROS_ACESSO_PLATAFORMA,
  ERROS_ESCRITA_PLATAFORMA,
  RespostasErro,
} from './respostas-erro.decorator';

/** Landings de todas as organizações (spec 010, RF23): consulta e retirada com motivo. */
@ApiTags('plataforma')
@Controller('plataforma/landings')
@ExigePermissao('plataforma:ler')
@RespostasErro(ERROS_ACESSO_PLATAFORMA)
export class PlataformaLandingsControlador {
  constructor(
    private readonly listarLandings: ListarLandingsPlataformaCasoDeUso,
    private readonly obterLanding: ObterLandingPlataformaCasoDeUso,
    private readonly retirarLanding: RetirarLandingPlataformaCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listarLandingsPlataforma', summary: 'Landings com filtros' })
  @ApiResponse({ status: 200, standardSchema: paginaLandingsEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA')
  async listar(
    @Query({ schema: listarLandingsEsquema }) consulta: ListarLandingsEntrada,
  ): Promise<PaginaLandingsResposta> {
    const pagina = await this.listarLandings.executar({
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.organizacaoId === undefined ? {} : { organizacaoId: consulta.organizacaoId }),
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
      ...(consulta.slug === undefined ? {} : { slug: consulta.slug }),
    });
    return paraPagina(pagina, paraLandingResumo);
  }

  @Get(':id')
  @ApiOperation({
    operationId: 'obterLandingPlataforma',
    summary: 'Landing com conteúdo, URL e publicações',
  })
  @ApiResponse({ status: 200, standardSchema: landingDetalheEsquema })
  @RespostasErro('PLATAFORMA_LANDING_NAO_ENCONTRADA')
  async obter(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
  ): Promise<LandingDetalheResposta> {
    return paraLandingDetalhe(await this.obterLanding.executar({ landingId: parametros.id }));
  }

  @Post(':id/retirar')
  @HttpCode(HttpStatus.OK)
  @ExigePermissao('plataforma:moderar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'retirarLandingPlataforma',
    summary: 'Retira a landing do ar (sem reembolso)',
  })
  @ApiResponse({ status: 200, standardSchema: landingDetalheEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_MOTIVO_OBRIGATORIO',
    'PLATAFORMA_LANDING_NAO_ENCONTRADA',
  )
  async retirar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Body({ schema: motivoEsquema }) corpo: MotivoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<LandingDetalheResposta> {
    const detalhe = await this.retirarLanding.executar({
      landingId: parametros.id,
      motivo: corpo.motivo,
      ator: atorDaRequisicao(usuario),
    });
    return paraLandingDetalhe(detalhe);
  }
}
