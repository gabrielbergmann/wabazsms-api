import { Inject, Injectable } from '@nestjs/common';
import {
  MEMBRO_REPOSITORIO,
  type MembroRepositorio,
  type VinculoAtivo,
} from '../portas/membro.repositorio';

/** Organizações em que o usuário é membro ativo, na ordem de preferência (RF24, RF25). */
@Injectable()
export class ListarOrganizacoesDoUsuarioCasoDeUso {
  constructor(@Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio) {}

  executar(entrada: { usuarioId: string }): Promise<VinculoAtivo[]> {
    return this.membros.listarAtivosDoUsuario(entrada.usuarioId);
  }
}
