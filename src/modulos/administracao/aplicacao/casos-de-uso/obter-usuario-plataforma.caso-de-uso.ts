import { Inject, Injectable } from '@nestjs/common';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import {
  ORGANIZACOES_PLATAFORMA,
  type OrganizacoesPlataformaPorta,
  type VinculoUsuarioPlataforma,
} from '../portas/organizacoes-plataforma.porta';
import {
  type UsuarioPlataforma,
  USUARIOS_PLATAFORMA,
  type UsuariosPlataformaPorta,
} from '../portas/usuarios-plataforma.porta';

export interface UsuarioPlataformaDetalhe {
  usuario: UsuarioPlataforma;
  organizacoes: VinculoUsuarioPlataforma[];
}

/**
 * RF16: um usuário com organizações e perfis, e-mail confirmado, 2FA, último login e status.
 * Inexistente: `PLATAFORMA_USUARIO_NAO_ENCONTRADO`.
 */
@Injectable()
export class ObterUsuarioPlataformaCasoDeUso {
  constructor(
    @Inject(USUARIOS_PLATAFORMA) private readonly usuarios: UsuariosPlataformaPorta,
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
  ) {}

  async executar(entrada: { usuarioId: string }): Promise<UsuarioPlataformaDetalhe> {
    const usuario = await this.usuarios.obter(entrada.usuarioId);
    if (usuario === null) throw PlataformaErros.usuarioNaoEncontrado();
    const organizacoes = await this.organizacoes.organizacoesDoUsuario(usuario.id);
    return { usuario, organizacoes };
  }
}
