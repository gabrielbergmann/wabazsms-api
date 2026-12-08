import { Injectable } from '@nestjs/common';
import { BloquearUsuarioCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/bloquear-usuario.caso-de-uso';
import { DesbloquearUsuarioCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/desbloquear-usuario.caso-de-uso';
import { ListarUsuariosPlataformaCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/listar-usuarios-plataforma.caso-de-uso';
import { ObterUsuarioPlataformaCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/obter-usuario-plataforma.caso-de-uso';
import type { UsuarioPlataforma as UsuarioIdentidade } from '../../../identidade/aplicacao/casos-de-uso/usuario-plataforma-visao';
import type { Pagina } from '../../aplicacao/contratos-plataforma';
import type {
  EntradaBloqueioUsuario,
  FiltroUsuariosPlataforma,
  UsuarioPlataforma,
  UsuariosPlataformaPorta,
} from '../../aplicacao/portas/usuarios-plataforma.porta';
import { aoRecusar } from './erros-donos';

const USUARIO_NAO_ENCONTRADO = ['IDENTIDADE_USUARIO_NAO_ENCONTRADO'];

export function usuarioPlataforma(usuario: UsuarioIdentidade): UsuarioPlataforma {
  return {
    ...usuario,
    documento:
      usuario.documento === null
        ? null
        : { tipo: usuario.documento.tipo, numero: usuario.documento.numero },
  };
}

/** Usuários e bloqueio pelos casos de uso exportados da 002. */
@Injectable()
export class UsuariosPlataformaAdaptador implements UsuariosPlataformaPorta {
  constructor(
    private readonly listarUsuarios: ListarUsuariosPlataformaCasoDeUso,
    private readonly obterUsuario: ObterUsuarioPlataformaCasoDeUso,
    private readonly bloquearUsuario: BloquearUsuarioCasoDeUso,
    private readonly desbloquearUsuario: DesbloquearUsuarioCasoDeUso,
  ) {}

  async listar(filtro: FiltroUsuariosPlataforma): Promise<Pagina<UsuarioPlataforma>> {
    const pagina = await this.listarUsuarios.executar(filtro);
    return { ...pagina, itens: pagina.itens.map(usuarioPlataforma) };
  }

  async obter(usuarioId: string): Promise<UsuarioPlataforma | null> {
    const usuario = await aoRecusar(
      this.obterUsuario.executar({ usuarioId }),
      USUARIO_NAO_ENCONTRADO,
      null,
    );
    return usuario === null ? null : usuarioPlataforma(usuario);
  }

  bloquear(entrada: EntradaBloqueioUsuario): Promise<boolean> {
    return this.mudar(this.bloquearUsuario, entrada);
  }

  desbloquear(entrada: EntradaBloqueioUsuario): Promise<boolean> {
    return this.mudar(this.desbloquearUsuario, entrada);
  }

  private async mudar(
    casoDeUso: BloquearUsuarioCasoDeUso | DesbloquearUsuarioCasoDeUso,
    entrada: EntradaBloqueioUsuario,
  ): Promise<boolean> {
    const mudanca = casoDeUso
      .executar({
        usuarioId: entrada.usuarioId,
        motivo: entrada.motivo,
        autorUsuarioId: entrada.ator.usuarioId,
        ...(entrada.ator.ip === undefined ? {} : { ip: entrada.ator.ip }),
        ...(entrada.ator.rastreio === undefined ? {} : { rastreio: entrada.ator.rastreio }),
      })
      .then(() => true);
    return aoRecusar(mudanca, USUARIO_NAO_ENCONTRADO, false);
  }
}
