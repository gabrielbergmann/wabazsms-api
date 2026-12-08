import { Injectable } from '@nestjs/common';
import { ListarAuditoriaCasoDeUso } from '../../../auditoria/aplicacao/listar-auditoria.caso-de-uso';
import type { Pagina } from '../../aplicacao/contratos-plataforma';
import type {
  AuditoriaPlataformaPorta,
  FiltroAuditoriaPlataforma,
  RegistroAuditoriaPlataforma,
} from '../../aplicacao/portas/auditoria-plataforma.porta';

/** Trilha de auditoria pelo caso de uso exportado da 001. */
@Injectable()
export class AuditoriaPlataformaAdaptador implements AuditoriaPlataformaPorta {
  constructor(private readonly listarAuditoria: ListarAuditoriaCasoDeUso) {}

  listar(filtro: FiltroAuditoriaPlataforma): Promise<Pagina<RegistroAuditoriaPlataforma>> {
    return this.listarAuditoria.executar(filtro);
  }
}
