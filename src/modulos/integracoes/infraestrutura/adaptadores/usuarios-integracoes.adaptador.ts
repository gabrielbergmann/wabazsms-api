import { Injectable } from '@nestjs/common';
import { BuscarUsuariosPorIdsCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import type { UsuariosIntegracoesPorta } from '../../aplicacao/portas/usuarios-integracoes.porta';

/** Nomes de quem criou as chaves pela identidade (spec 002). */
@Injectable()
export class UsuariosIntegracoesAdaptador implements UsuariosIntegracoesPorta {
  constructor(private readonly buscarUsuarios: BuscarUsuariosPorIdsCasoDeUso) {}

  async nomes(ids: readonly string[]): Promise<Map<string, string>> {
    const usuarios = await this.buscarUsuarios.executar({ ids });
    return new Map(usuarios.map((usuario) => [usuario.id, usuario.nome]));
  }
}
