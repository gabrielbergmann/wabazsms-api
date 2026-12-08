import { Inject, Injectable } from '@nestjs/common';
import {
  AUDITORIA_REPOSITORIO,
  type AuditoriaRepositorio,
  type FiltroAuditoria,
  type RegistroAuditoriaLido,
} from './auditoria.repositorio';

export interface PaginaAuditoria {
  itens: RegistroAuditoriaLido[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** Trilha de auditoria para a plataforma, do mais recente para o mais antigo (spec 010, RF24). */
@Injectable()
export class ListarAuditoriaCasoDeUso {
  constructor(@Inject(AUDITORIA_REPOSITORIO) private readonly repositorio: AuditoriaRepositorio) {}

  async executar(filtro: FiltroAuditoria): Promise<PaginaAuditoria> {
    const { itens, total } = await this.repositorio.listar(filtro);
    return { itens, total, pagina: filtro.pagina, tamanho: filtro.tamanho };
  }
}
