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
import type { PerfilPlataforma } from '../../dominio/usuario.entidade';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { EncerrarSessoesDoUsuarioCasoDeUso } from './encerrar-sessoes-do-usuario.caso-de-uso';

/**
 * Grava o perfil de plataforma de uma conta existente (RF38 da spec 002), chamado pelo comando
 * `pnpm admin:definir-perfil`. Encerra as sessões para o perfil novo valer na hora.
 */
@Injectable()
export class DefinirPerfilPlataformaCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly encerrarSessoes: EncerrarSessoesDoUsuarioCasoDeUso,
  ) {}

  async executar(entrada: {
    email: string;
    perfil: PerfilPlataforma | null;
  }): Promise<{ usuarioId: string }> {
    const usuario = await this.transacao.emTransacao(async () => {
      const encontrado = await this.usuarios.buscarPorEmail(entrada.email.trim().toLowerCase());
      if (encontrado === null) throw IdentidadeErros.usuarioNaoEncontrado();
      const anterior = encontrado.perfilPlataforma;
      encontrado.definirPerfilPlataforma(entrada.perfil, this.relogio.agora());
      await this.usuarios.salvar(encontrado);
      await this.auditoria.registrar({
        acao: 'usuario.perfil_plataforma_definido',
        atorTipo: 'SISTEMA',
        recursoTipo: 'usuario',
        recursoId: encontrado.id,
        dados: { origem: 'COMANDO', anterior, novo: entrada.perfil },
      });
      return encontrado;
    });
    await this.encerrarSessoes.executar({ usuarioId: usuario.id });
    return { usuarioId: usuario.id };
  }
}
