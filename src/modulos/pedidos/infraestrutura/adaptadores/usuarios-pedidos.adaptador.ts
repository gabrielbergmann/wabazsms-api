import { Injectable } from '@nestjs/common';
import { BuscarUsuariosPorIdsCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import type { UsuariosPedidosPorta } from '../../aplicacao/portas/usuarios.porta';

/** Nomes de quem criou os pedidos pela identidade (spec 002). */
@Injectable()
export class UsuariosPedidosAdaptador implements UsuariosPedidosPorta {
  constructor(private readonly buscarUsuarios: BuscarUsuariosPorIdsCasoDeUso) {}

  async nomes(ids: readonly string[]): Promise<Map<string, string>> {
    const unicos = [...new Set(ids)];
    if (unicos.length === 0) return new Map();
    const usuarios = await this.buscarUsuarios.executar({ ids: unicos });
    return new Map(usuarios.map((usuario) => [usuario.id, usuario.nome]));
  }
}
