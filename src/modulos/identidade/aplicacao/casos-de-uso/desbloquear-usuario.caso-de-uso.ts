import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import type { EntradaBloqueioUsuario } from './bloquear-usuario.caso-de-uso';

/**
 * Spec 010 (RF17): volta o usuário a `ATIVO` (ele entra de novo pelo login normal) e audita
 * `plataforma.usuario_desbloqueado` com o motivo. Repetir num usuário ativo não muda nada.
 */
@Injectable()
export class DesbloquearUsuarioCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(entrada: EntradaBloqueioUsuario): Promise<void> {
    await this.transacao.emTransacao(async () => {
      const usuario = await this.usuarios.buscarPorIdComBloqueio(entrada.usuarioId);
      if (usuario === null) throw IdentidadeErros.usuarioNaoEncontrado();
      if (!usuario.desbloquear(this.relogio.agora())) return;
      await this.usuarios.salvar(usuario);
      await this.auditoria.registrar({
        acao: 'plataforma.usuario_desbloqueado',
        atorTipo: 'USUARIO',
        atorId: entrada.autorUsuarioId,
        recursoTipo: 'usuario',
        recursoId: usuario.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { motivo: entrada.motivo, antes: 'BLOQUEADO', depois: 'ATIVO' },
      });
    });
  }
}
