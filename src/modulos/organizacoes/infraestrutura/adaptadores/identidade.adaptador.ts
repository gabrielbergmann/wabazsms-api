import { Injectable } from '@nestjs/common';
import { BuscarUsuarioPorEmailCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/buscar-usuario-por-email.caso-de-uso';
import {
  BuscarUsuariosPorIdsCasoDeUso,
  type UsuarioResumo,
} from '../../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import { EncerrarSessoesDoUsuarioCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/encerrar-sessoes-do-usuario.caso-de-uso';
import type { SessoesPorta } from '../../aplicacao/portas/sessoes.porta';
import type { UsuarioDaEquipe, UsuariosPorta } from '../../aplicacao/portas/usuarios.porta';

const paraUsuarioDaEquipe = (usuario: UsuarioResumo): UsuarioDaEquipe => ({
  id: usuario.id,
  nome: usuario.nome,
  email: usuario.email,
  status: usuario.status,
});

/** Ponte para o módulo identidade, pelos casos de uso que ele exporta (spec 003). */
@Injectable()
export class IdentidadeAdaptador implements UsuariosPorta, SessoesPorta {
  constructor(
    private readonly buscarPorIdsCasoDeUso: BuscarUsuariosPorIdsCasoDeUso,
    private readonly buscarPorEmailCasoDeUso: BuscarUsuarioPorEmailCasoDeUso,
    private readonly encerrarSessoes: EncerrarSessoesDoUsuarioCasoDeUso,
  ) {}

  async buscarPorIds(ids: readonly string[]): Promise<UsuarioDaEquipe[]> {
    const usuarios = await this.buscarPorIdsCasoDeUso.executar({ ids });
    return usuarios.map(paraUsuarioDaEquipe);
  }

  async buscarPorEmail(email: string): Promise<UsuarioDaEquipe | null> {
    const usuario = await this.buscarPorEmailCasoDeUso.executar({ email });
    return usuario === null ? null : paraUsuarioDaEquipe(usuario);
  }

  async encerrarTodasDoUsuario(usuarioId: string): Promise<void> {
    await this.encerrarSessoes.executar({ usuarioId });
  }
}
