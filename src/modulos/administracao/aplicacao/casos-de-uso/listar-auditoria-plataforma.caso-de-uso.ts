import { Inject, Injectable } from '@nestjs/common';
import { periodoDosDias } from '../../dominio/periodo';
import type { Pagina } from '../contratos-plataforma';
import {
  AUDITORIA_PLATAFORMA,
  type AuditoriaPlataformaPorta,
  type FiltroAuditoriaPlataforma,
  type RegistroAuditoriaPlataforma,
} from '../portas/auditoria-plataforma.porta';

export type EntradaListarAuditoria = Omit<FiltroAuditoriaPlataforma, 'inicio' | 'fim'> & {
  /** `AAAA-MM-DD`, dia de São Paulo, inclusivo. */
  de?: string;
  ate?: string;
};

/**
 * RF24: trilha com filtros de ação, organização, ator, tipo e id do recurso e período, do mais
 * recente para o mais antigo, paginada.
 */
@Injectable()
export class ListarAuditoriaPlataformaCasoDeUso {
  constructor(@Inject(AUDITORIA_PLATAFORMA) private readonly auditoria: AuditoriaPlataformaPorta) {}

  executar(entrada: EntradaListarAuditoria): Promise<Pagina<RegistroAuditoriaPlataforma>> {
    const { de, ate, ...filtro } = entrada;
    return this.auditoria.listar({ ...filtro, ...periodoDosDias(de, ate) });
  }
}
