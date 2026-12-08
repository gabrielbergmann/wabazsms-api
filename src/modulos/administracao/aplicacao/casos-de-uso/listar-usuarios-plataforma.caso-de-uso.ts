import { Inject, Injectable } from '@nestjs/common';
import type { Pagina } from '../contratos-plataforma';
import {
  type FiltroUsuariosPlataforma,
  type UsuarioPlataforma,
  USUARIOS_PLATAFORMA,
  type UsuariosPlataformaPorta,
} from '../portas/usuarios-plataforma.porta';

/** Usuários com busca por nome ou e-mail e filtros de status e perfil de plataforma (RF16). */
@Injectable()
export class ListarUsuariosPlataformaCasoDeUso {
  constructor(@Inject(USUARIOS_PLATAFORMA) private readonly usuarios: UsuariosPlataformaPorta) {}

  executar(filtro: FiltroUsuariosPlataforma): Promise<Pagina<UsuarioPlataforma>> {
    return this.usuarios.listar(filtro);
  }
}
