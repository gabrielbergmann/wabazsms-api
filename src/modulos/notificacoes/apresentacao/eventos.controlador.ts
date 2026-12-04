import { Controller, type MessageEvent, Req, Sse } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { map, type Observable } from 'rxjs';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { COOKIE_SESSAO } from '../../../compartilhado/apresentacao/seguranca/guarda-origem';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { AbrirFluxoEventosCasoDeUso } from '../aplicacao/casos-de-uso/abrir-fluxo-eventos.caso-de-uso';

const semSessao = (): ErroDominio =>
  new ErroDominio({
    codigo: 'IDENTIDADE_NAO_AUTENTICADO',
    tipo: 'NAO_AUTENTICADO',
    mensagemUsuario: 'Sua sessão terminou. Entre de novo para continuar.',
  });

/**
 * Eventos em tempo real da organização ativa por SSE (RF29 a RF31, ADR-008 da spec 003). O
 * `@Sse()` do Nest já manda `Cache-Control: no-cache, no-transform` e `X-Accel-Buffering: no`.
 */
@ApiTags('eventos')
@Controller('eventos')
export class EventosControlador {
  constructor(private readonly abrirFluxo: AbrirFluxoEventosCasoDeUso) {}

  @Sse()
  @ExigePermissao('organizacao:ler')
  @ApiOperation({
    operationId: 'assinarEventos',
    summary: 'Fluxo SSE: ping, sessao.encerrada, organizacao.atualizada, notificacao.criada…',
  })
  @ApiProduces('text/event-stream')
  @ApiResponse({ status: 200, description: 'Fluxo `text/event-stream` (id, event, data JSON)' })
  eventos(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Req() req: Request,
  ): Observable<MessageEvent> {
    const cookies: Record<string, unknown> = req.cookies;
    const tokenSessao = cookies[COOKIE_SESSAO];
    if (typeof tokenSessao !== 'string' || usuario.organizacaoId === null) throw semSessao();
    return this.abrirFluxo
      .executar({
        usuarioId: usuario.usuarioId,
        organizacaoId: usuario.organizacaoId,
        tokenSessao,
      })
      .pipe(
        map((mensagem): MessageEvent => ({
          ...(mensagem.id === undefined ? {} : { id: mensagem.id }),
          type: mensagem.tipo,
          data: mensagem.dados,
        })),
      );
  }
}
