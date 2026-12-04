import { Injectable } from '@nestjs/common';
import { BuscarUsuariosPorIdsCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import type { UsuariosPagamentosPorta } from '../../aplicacao/portas/usuarios.porta';

/** E-mail do pagador pela `identidade` (exportado `BuscarUsuariosPorIdsCasoDeUso`). */
@Injectable()
export class UsuariosAdaptador implements UsuariosPagamentosPorta {
  constructor(private readonly buscarUsuarios: BuscarUsuariosPorIdsCasoDeUso) {}

  async emailDe(usuarioId: string): Promise<string> {
    const [usuario] = await this.buscarUsuarios.executar({ ids: [usuarioId] });
    if (usuario === undefined) throw new Error('Usuário da recarga não encontrado.');
    return usuario.email;
  }
}
