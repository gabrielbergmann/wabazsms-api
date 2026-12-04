import { Inject, Injectable } from '@nestjs/common';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import type { UsuarioResumo } from './buscar-usuarios-por-ids.caso-de-uso';

/** Dados públicos do usuário de um e-mail (exportado para convites, spec 003). */
@Injectable()
export class BuscarUsuarioPorEmailCasoDeUso {
  constructor(@Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio) {}

  async executar(entrada: { email: string }): Promise<UsuarioResumo | null> {
    const usuario = await this.usuarios.buscarPorEmail(entrada.email.trim().toLowerCase());
    if (usuario === null) return null;
    return {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      status: usuario.status,
      perfilPlataforma: usuario.perfilPlataforma,
      emailConfirmado: usuario.ehEmailConfirmado(),
    };
  }
}
