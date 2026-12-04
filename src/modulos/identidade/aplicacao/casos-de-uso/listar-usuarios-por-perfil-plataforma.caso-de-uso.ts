import { Inject, Injectable } from '@nestjs/common';
import type { PerfilPlataforma } from '../../dominio/usuario.entidade';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';

/** Ids dos usuários `ATIVO` com o perfil de plataforma (exportado para as notificações). */
@Injectable()
export class ListarUsuariosPorPerfilPlataformaCasoDeUso {
  constructor(@Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio) {}

  async executar(entrada: { perfil: PerfilPlataforma }): Promise<string[]> {
    const usuarios = await this.usuarios.listarAtivosPorPerfilPlataforma(entrada.perfil);
    return usuarios.map((usuario) => usuario.id);
  }
}
