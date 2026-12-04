import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { AlterarPerfilMembroCasoDeUso } from '../aplicacao/casos-de-uso/alterar-perfil-membro.caso-de-uso';
import { DesativarMembroCasoDeUso } from '../aplicacao/casos-de-uso/desativar-membro.caso-de-uso';
import { ListarMembrosCasoDeUso } from '../aplicacao/casos-de-uso/listar-membros.caso-de-uso';
import { ReativarMembroCasoDeUso } from '../aplicacao/casos-de-uso/reativar-membro.caso-de-uso';
import { RemoverMembroCasoDeUso } from '../aplicacao/casos-de-uso/remover-membro.caso-de-uso';
import { atorDe, paraMembroResposta } from './mapeadores';
import {
  type AlterarPerfilEntrada,
  alterarPerfilEsquema,
  type IdEntrada,
  idEsquema,
  type ListarMembrosEntrada,
  listarMembrosEsquema,
  type MembroResposta,
  membroEsquema,
  type PaginaMembrosResposta,
  paginaMembrosEsquema,
} from './organizacoes.esquemas';

/** Membros da organização ativa (RF09 a RF15 da spec 003). `{id}` é o id do membro. */
@ApiTags('membros')
@Controller('membros')
@ExigePermissao('equipe:gerenciar')
export class MembrosControlador {
  constructor(
    private readonly listarMembros: ListarMembrosCasoDeUso,
    private readonly alterarPerfil: AlterarPerfilMembroCasoDeUso,
    private readonly desativarMembro: DesativarMembroCasoDeUso,
    private readonly reativarMembro: ReativarMembroCasoDeUso,
    private readonly removerMembro: RemoverMembroCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listarMembros', summary: 'Membros da organização, paginados' })
  @ApiResponse({ status: 200, standardSchema: paginaMembrosEsquema })
  async listar(
    @Query({ schema: listarMembrosEsquema }) filtro: ListarMembrosEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaMembrosResposta> {
    const ator = atorDe(usuario);
    const pagina = await this.listarMembros.executar({
      organizacaoId: ator.organizacaoId,
      usuarioIdAtual: ator.usuarioId,
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
      ...(filtro.perfil === undefined ? {} : { perfil: filtro.perfil }),
    });
    return { ...pagina, itens: pagina.itens.map(paraMembroResposta) };
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'alterarPerfilMembro', summary: 'Altera o perfil do membro' })
  @ApiResponse({ status: 200, standardSchema: membroEsquema })
  async alterar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Body({ schema: alterarPerfilEsquema }) corpo: AlterarPerfilEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<MembroResposta> {
    return paraMembroResposta(
      await this.alterarPerfil.executar({
        ator: atorDe(usuario),
        membroId: parametros.id,
        perfil: corpo.perfil,
      }),
    );
  }

  @Post(':id/desativar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'desativarMembro',
    summary: 'Desativa o membro e encerra as sessões dele',
  })
  @ApiResponse({ status: 200, standardSchema: membroEsquema })
  async desativar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<MembroResposta> {
    return paraMembroResposta(
      await this.desativarMembro.executar({ ator: atorDe(usuario), membroId: parametros.id }),
    );
  }

  @Post(':id/reativar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'reativarMembro', summary: 'Reativa um membro desativado' })
  @ApiResponse({ status: 200, standardSchema: membroEsquema })
  async reativar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<MembroResposta> {
    return paraMembroResposta(
      await this.reativarMembro.executar({ ator: atorDe(usuario), membroId: parametros.id }),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'removerMembro',
    summary: 'Remove o membro da organização e encerra as sessões dele',
  })
  async remover(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.removerMembro.executar({ ator: atorDe(usuario), membroId: parametros.id });
  }
}
