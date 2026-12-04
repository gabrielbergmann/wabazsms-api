import { Inject, Injectable } from '@nestjs/common';
import type { PerfilPlataforma, StatusUsuario } from '../../dominio/usuario.entidade';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';

export interface UsuarioResumo {
  id: string;
  nome: string;
  email: string;
  status: StatusUsuario;
  perfilPlataforma: PerfilPlataforma | null;
  emailConfirmado: boolean;
}

/** Dados públicos de vários usuários (exportado para membros, convites e notificações). */
@Injectable()
export class BuscarUsuariosPorIdsCasoDeUso {
  constructor(@Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio) {}

  async executar(entrada: { ids: readonly string[] }): Promise<UsuarioResumo[]> {
    if (entrada.ids.length === 0) return [];
    const usuarios = await this.usuarios.buscarPorIds([...new Set(entrada.ids)]);
    return usuarios.map((usuario) => ({
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      status: usuario.status,
      perfilPlataforma: usuario.perfilPlataforma,
      emailConfirmado: usuario.ehEmailConfirmado(),
    }));
  }
}
