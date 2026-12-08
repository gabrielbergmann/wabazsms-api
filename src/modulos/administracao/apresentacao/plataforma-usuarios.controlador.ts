import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { AlterarBloqueioUsuarioCasoDeUso } from '../aplicacao/casos-de-uso/alterar-bloqueio-usuario.caso-de-uso';
import { ListarUsuariosPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-usuarios-plataforma.caso-de-uso';
import { ObterUsuarioPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/obter-usuario-plataforma.caso-de-uso';
import { atorDaRequisicao, paraPagina, paraUsuarioDetalhe, paraUsuarioResumo } from './mapeadores';
import {
  type IdEntrada,
  idEsquema,
  type ListarUsuariosEntrada,
  listarUsuariosEsquema,
  type MotivoEntrada,
  motivoEsquema,
  type PaginaUsuariosResposta,
  paginaUsuariosEsquema,
  type UsuarioDetalheResposta,
  usuarioDetalheEsquema,
} from './plataforma.esquemas';
import {
  ERROS_ACESSO_PLATAFORMA,
  ERROS_ESCRITA_PLATAFORMA,
  RespostasErro,
} from './respostas-erro.decorator';

/**
 * Usuários de toda a plataforma (spec 010, RF16 a RF18): consulta e bloqueio com motivo, que
 * encerra as sessões. Sem hash de senha nem segredo de 2FA; documento mascarado.
 */
@ApiTags('plataforma')
@Controller('plataforma/usuarios')
@ExigePermissao('plataforma:ler')
@RespostasErro(ERROS_ACESSO_PLATAFORMA)
export class PlataformaUsuariosControlador {
  constructor(
    private readonly listarUsuarios: ListarUsuariosPlataformaCasoDeUso,
    private readonly obterUsuario: ObterUsuarioPlataformaCasoDeUso,
    private readonly alterarBloqueio: AlterarBloqueioUsuarioCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listarUsuariosPlataforma', summary: 'Usuários por nome ou e-mail' })
  @ApiResponse({ status: 200, standardSchema: paginaUsuariosEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA')
  async listar(
    @Query({ schema: listarUsuariosEsquema }) consulta: ListarUsuariosEntrada,
  ): Promise<PaginaUsuariosResposta> {
    const pagina = await this.listarUsuarios.executar({
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.busca === undefined ? {} : { busca: consulta.busca }),
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
      ...(consulta.perfilPlataforma === undefined
        ? {}
        : { perfilPlataforma: consulta.perfilPlataforma }),
    });
    return paraPagina(pagina, paraUsuarioResumo);
  }

  @Get(':id')
  @ApiOperation({ operationId: 'obterUsuarioPlataforma', summary: 'Usuário com organizações' })
  @ApiResponse({ status: 200, standardSchema: usuarioDetalheEsquema })
  @RespostasErro('PLATAFORMA_USUARIO_NAO_ENCONTRADO')
  async obter(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
  ): Promise<UsuarioDetalheResposta> {
    return paraUsuarioDetalhe(await this.obterUsuario.executar({ usuarioId: parametros.id }));
  }

  @Post(':id/bloquear')
  @HttpCode(HttpStatus.OK)
  @ExigePermissao('plataforma:moderar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'bloquearUsuarioPlataforma',
    summary: 'Bloqueia o usuário e encerra as sessões',
  })
  @ApiResponse({ status: 200, standardSchema: usuarioDetalheEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_MOTIVO_OBRIGATORIO',
    'PLATAFORMA_USUARIO_NAO_ENCONTRADO',
    'PLATAFORMA_USUARIO_PROTEGIDO',
  )
  bloquear(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Body({ schema: motivoEsquema }) corpo: MotivoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<UsuarioDetalheResposta> {
    return this.mudarBloqueio(parametros.id, true, corpo.motivo, usuario);
  }

  @Post(':id/desbloquear')
  @HttpCode(HttpStatus.OK)
  @ExigePermissao('plataforma:moderar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({ operationId: 'desbloquearUsuarioPlataforma', summary: 'Desbloqueia' })
  @ApiResponse({ status: 200, standardSchema: usuarioDetalheEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_MOTIVO_OBRIGATORIO',
    'PLATAFORMA_USUARIO_NAO_ENCONTRADO',
  )
  desbloquear(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Body({ schema: motivoEsquema }) corpo: MotivoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<UsuarioDetalheResposta> {
    return this.mudarBloqueio(parametros.id, false, corpo.motivo, usuario);
  }

  private async mudarBloqueio(
    usuarioId: string,
    bloquear: boolean,
    motivo: string,
    usuario: UsuarioAutenticado,
  ): Promise<UsuarioDetalheResposta> {
    const detalhe = await this.alterarBloqueio.executar({
      usuarioId,
      bloquear,
      motivo,
      ator: atorDaRequisicao(usuario),
    });
    return paraUsuarioDetalhe(detalhe);
  }
}
