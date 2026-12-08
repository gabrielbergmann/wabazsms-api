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
import { EncerrarSessoesDoUsuarioCasoDeUso } from './encerrar-sessoes-do-usuario.caso-de-uso';

/** Entrada comum do bloqueio e do desbloqueio pela plataforma (spec 010). */
export interface EntradaBloqueioUsuario {
  usuarioId: string;
  /** Já validado por quem chama (10 a 500 caracteres). */
  motivo: string;
  autorUsuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * Spec 010 (RF17, RF18): bloqueia o usuário com motivo, recusa o próprio autor e quem tem
 * perfil de plataforma, audita `plataforma.usuario_bloqueado` e, depois do commit, encerra as
 * sessões e os desafios de 2FA dele (a próxima requisição com o cookie responde 401). Repetir
 * num usuário já bloqueado não muda nada.
 */
@Injectable()
export class BloquearUsuarioCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly encerrarSessoes: EncerrarSessoesDoUsuarioCasoDeUso,
  ) {}

  async executar(entrada: EntradaBloqueioUsuario): Promise<void> {
    if (entrada.usuarioId === entrada.autorUsuarioId) {
      throw IdentidadeErros.usuarioProtegido('PROPRIO_AUTOR');
    }
    await this.transacao.emTransacao(async () => {
      const usuario = await this.usuarios.buscarPorIdComBloqueio(entrada.usuarioId);
      if (usuario === null) throw IdentidadeErros.usuarioNaoEncontrado();
      if (usuario.perfilPlataforma !== null) {
        throw IdentidadeErros.usuarioProtegido('PERFIL_PLATAFORMA');
      }
      if (!usuario.bloquear(entrada.motivo, this.relogio.agora())) return;
      await this.usuarios.salvar(usuario);
      await this.auditoria.registrar({
        acao: 'plataforma.usuario_bloqueado',
        atorTipo: 'USUARIO',
        atorId: entrada.autorUsuarioId,
        recursoTipo: 'usuario',
        recursoId: usuario.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { motivo: entrada.motivo, antes: 'ATIVO', depois: 'BLOQUEADO' },
      });
    });
    await this.encerrarSessoes.executar({ usuarioId: entrada.usuarioId });
  }
}
