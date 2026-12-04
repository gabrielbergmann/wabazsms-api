import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApenasSessao } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { ListarNotificacoesCasoDeUso } from '../aplicacao/casos-de-uso/listar-notificacoes.caso-de-uso';
import { MarcarNotificacaoLidaCasoDeUso } from '../aplicacao/casos-de-uso/marcar-notificacao-lida.caso-de-uso';
import { MarcarTodasNotificacoesLidasCasoDeUso } from '../aplicacao/casos-de-uso/marcar-todas-notificacoes-lidas.caso-de-uso';
import type { NotificacaoVisao } from '../aplicacao/casos-de-uso/notificacao-visao';
import {
  type IdNotificacaoEntrada,
  idNotificacaoEsquema,
  type ListarNotificacoesEntrada,
  listarNotificacoesEsquema,
  type NotificacaoResposta,
  type PaginaNotificacoesResposta,
  paginaNotificacoesEsquema,
} from './notificacoes.esquemas';

const paraResposta = (notificacao: NotificacaoVisao): NotificacaoResposta => ({
  ...notificacao,
  lidaEm: notificacao.lidaEm?.toISOString() ?? null,
  criadoEm: notificacao.criadoEm.toISOString(),
});

/** Notificações no app do usuário da sessão (RF25 e RF26 da spec 003). */
@ApiTags('notificacoes')
@Controller('notificacoes')
@ApenasSessao()
export class NotificacoesControlador {
  constructor(
    private readonly listarNotificacoes: ListarNotificacoesCasoDeUso,
    private readonly marcarLida: MarcarNotificacaoLidaCasoDeUso,
    private readonly marcarTodas: MarcarTodasNotificacoesLidasCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({
    operationId: 'listarNotificacoes',
    summary: 'Notificações da organização ativa e da plataforma, mais novas primeiro',
  })
  @ApiResponse({ status: 200, standardSchema: paginaNotificacoesEsquema })
  async listar(
    @Query({ schema: listarNotificacoesEsquema }) filtro: ListarNotificacoesEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaNotificacoesResposta> {
    const pagina = await this.listarNotificacoes.executar({
      usuarioId: usuario.usuarioId,
      organizacaoId: usuario.organizacaoId,
      ...filtro,
    });
    return { ...pagina, itens: pagina.itens.map(paraResposta) };
  }

  @Post('marcar-todas-lidas')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'marcarTodasNotificacoesLidas', summary: 'Marca todas como lidas' })
  async marcarTodasLidas(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<void> {
    await this.marcarTodas.executar({
      usuarioId: usuario.usuarioId,
      organizacaoId: usuario.organizacaoId,
    });
  }

  @Post(':id/lida')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'marcarNotificacaoLida',
    summary: 'Marca uma notificação como lida',
  })
  async marcarComoLida(
    @Param({ schema: idNotificacaoEsquema }) parametros: IdNotificacaoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.marcarLida.executar({ usuarioId: usuario.usuarioId, notificacaoId: parametros.id });
  }
}
