import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { Idempotente } from '../../../compartilhado/apresentacao/idempotencia/idempotente.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { AjustarSaldoManualmenteCasoDeUso } from '../aplicacao/casos-de-uso/ajustar-saldo-manualmente.caso-de-uso';
import { AlterarBloqueioOrganizacaoCasoDeUso } from '../aplicacao/casos-de-uso/alterar-bloqueio-organizacao.caso-de-uso';
import { ListarLancamentosPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-lancamentos-plataforma.caso-de-uso';
import { ListarOrganizacoesPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-organizacoes-plataforma.caso-de-uso';
import { ObterOrganizacaoPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/obter-organizacao-plataforma.caso-de-uso';
import {
  atorDaRequisicao,
  paraAjuste,
  paraLancamento,
  paraOrganizacaoDetalhe,
  paraOrganizacaoResumo,
  paraPagina,
} from './mapeadores';
import {
  type AjusteEntrada,
  type AjusteResposta,
  ajusteEntradaEsquema,
  ajusteRespostaEsquema,
  type IdEntrada,
  idEsquema,
  type ListarLancamentosEntrada,
  type ListarOrganizacoesEntrada,
  listarLancamentosEsquema,
  listarOrganizacoesEsquema,
  type MotivoEntrada,
  motivoEsquema,
  type OrganizacaoDetalheResposta,
  type OrganizacaoIdEntrada,
  organizacaoDetalheEsquema,
  organizacaoIdEsquema,
  type PaginaLancamentosResposta,
  type PaginaOrganizacoesResposta,
  paginaLancamentosEsquema,
  paginaOrganizacoesEsquema,
} from './plataforma.esquemas';
import {
  ERROS_ACESSO_PLATAFORMA,
  ERROS_ESCRITA_PLATAFORMA,
  ERROS_IDEMPOTENCIA,
  RespostasErro,
} from './respostas-erro.decorator';

/**
 * Organizações de todos os clientes (spec 010, RF15, RF17 a RF20, RF25 e RF26): consulta,
 * bloqueio com motivo, extrato e ajuste manual de saldo. O documento sai mascarado.
 */
@ApiTags('plataforma')
@Controller('plataforma/organizacoes')
@ExigePermissao('plataforma:ler')
@RespostasErro(ERROS_ACESSO_PLATAFORMA)
export class PlataformaOrganizacoesControlador {
  constructor(
    private readonly listarOrganizacoes: ListarOrganizacoesPlataformaCasoDeUso,
    private readonly obterOrganizacao: ObterOrganizacaoPlataformaCasoDeUso,
    private readonly alterarBloqueio: AlterarBloqueioOrganizacaoCasoDeUso,
    private readonly listarLancamentos: ListarLancamentosPlataformaCasoDeUso,
    private readonly ajustarSaldo: AjustarSaldoManualmenteCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({
    operationId: 'listarOrganizacoesPlataforma',
    summary: 'Organizações por nome, e-mail ou documento',
  })
  @ApiResponse({ status: 200, standardSchema: paginaOrganizacoesEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA')
  async listar(
    @Query({ schema: listarOrganizacoesEsquema }) consulta: ListarOrganizacoesEntrada,
  ): Promise<PaginaOrganizacoesResposta> {
    const pagina = await this.listarOrganizacoes.executar({
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.busca === undefined ? {} : { busca: consulta.busca }),
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
    });
    return paraPagina(pagina, paraOrganizacaoResumo);
  }

  @Get(':id')
  @ApiOperation({
    operationId: 'obterOrganizacaoPlataforma',
    summary: 'Organização com membros, saldo e contagens',
  })
  @ApiResponse({ status: 200, standardSchema: organizacaoDetalheEsquema })
  @RespostasErro('PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA')
  async obter(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
  ): Promise<OrganizacaoDetalheResposta> {
    return paraOrganizacaoDetalhe(
      await this.obterOrganizacao.executar({ organizacaoId: parametros.id }),
    );
  }

  @Post(':id/bloquear')
  @HttpCode(HttpStatus.OK)
  @ExigePermissao('plataforma:moderar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'bloquearOrganizacaoPlataforma',
    summary: 'Bloqueia a organização (app, API pública e landings)',
  })
  @ApiResponse({ status: 200, standardSchema: organizacaoDetalheEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_MOTIVO_OBRIGATORIO',
    'PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA',
  )
  bloquear(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Body({ schema: motivoEsquema }) corpo: MotivoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<OrganizacaoDetalheResposta> {
    return this.mudarBloqueio(parametros.id, true, corpo.motivo, usuario);
  }

  @Post(':id/desbloquear')
  @HttpCode(HttpStatus.OK)
  @ExigePermissao('plataforma:moderar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({ operationId: 'desbloquearOrganizacaoPlataforma', summary: 'Desbloqueia' })
  @ApiResponse({ status: 200, standardSchema: organizacaoDetalheEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_MOTIVO_OBRIGATORIO',
    'PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA',
  )
  desbloquear(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Body({ schema: motivoEsquema }) corpo: MotivoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<OrganizacaoDetalheResposta> {
    return this.mudarBloqueio(parametros.id, false, corpo.motivo, usuario);
  }

  @Get(':id/carteira/lancamentos')
  @ApiOperation({
    operationId: 'listarLancamentosOrganizacaoPlataforma',
    summary: 'Extrato da carteira da organização',
  })
  @ApiResponse({ status: 200, standardSchema: paginaLancamentosEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA', 'PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA')
  async lancamentos(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Query({ schema: listarLancamentosEsquema }) consulta: ListarLancamentosEntrada,
  ): Promise<PaginaLancamentosResposta> {
    const pagina = await this.listarLancamentos.executar({
      organizacaoId: parametros.id,
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.tipo === undefined ? {} : { tipos: [consulta.tipo] }),
      ...(consulta.de === undefined ? {} : { de: consulta.de }),
      ...(consulta.ate === undefined ? {} : { ate: consulta.ate }),
    });
    return paraPagina(pagina, paraLancamento);
  }

  @Post(':organizacaoId/carteira/ajustes')
  @ExigePermissao('plataforma:financeiro')
  @Idempotente({ escopoParametro: 'organizacaoId' })
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'ajustarSaldoOrganizacaoPlataforma',
    summary: 'Ajuste manual de saldo, com sinal, motivo e teto',
  })
  @ApiResponse({ status: 201, standardSchema: ajusteRespostaEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    ERROS_IDEMPOTENCIA,
    'PLATAFORMA_MOTIVO_OBRIGATORIO',
    'PLATAFORMA_AJUSTE_INVALIDO',
    'PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA',
    'PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE',
    'CARTEIRA_SALDO_INSUFICIENTE',
  )
  async ajustar(
    @Param({ schema: organizacaoIdEsquema }) parametros: OrganizacaoIdEntrada,
    @Body({ schema: ajusteEntradaEsquema }) corpo: AjusteEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<AjusteResposta> {
    const ajuste = await this.ajustarSaldo.executar({
      organizacaoId: parametros.organizacaoId,
      valorCentavos: corpo.valorCentavos,
      motivo: corpo.motivo,
      ator: atorDaRequisicao(usuario),
    });
    return paraAjuste(ajuste);
  }

  private async mudarBloqueio(
    organizacaoId: string,
    bloquear: boolean,
    motivo: string,
    usuario: UsuarioAutenticado,
  ): Promise<OrganizacaoDetalheResposta> {
    const detalhe = await this.alterarBloqueio.executar({
      organizacaoId,
      bloquear,
      motivo,
      ator: atorDaRequisicao(usuario),
    });
    return paraOrganizacaoDetalhe(detalhe);
  }
}
