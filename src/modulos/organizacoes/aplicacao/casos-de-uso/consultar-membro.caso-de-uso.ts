import { Inject, Injectable } from '@nestjs/common';
import type { PerfilMembro, StatusMembro } from '../../dominio/membro.entidade';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';

/** Perfil e status de um usuário numa organização (exportado: SSE, spec 009). */
@Injectable()
export class ConsultarMembroCasoDeUso {
  constructor(@Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio) {}

  async executar(entrada: {
    organizacaoId: string;
    usuarioId: string;
  }): Promise<{ perfil: PerfilMembro; status: StatusMembro } | null> {
    const membro = await this.membros.buscarDoUsuario(entrada.organizacaoId, entrada.usuarioId);
    return membro === null ? null : { perfil: membro.perfil, status: membro.status };
  }
}
