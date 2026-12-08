import { Inject, Injectable } from '@nestjs/common';
import { periodoDosDias } from '../../dominio/periodo';
import type { Pagina, StatusRecargaPlataforma } from '../contratos-plataforma';
import {
  RECARGAS_PLATAFORMA,
  type RecargaPlataforma,
  type RecargasPlataformaPorta,
} from '../portas/recargas-plataforma.porta';

/** Recargas com filtros de organização, status e período (dias de São Paulo) (RF22). */
@Injectable()
export class ListarRecargasPlataformaCasoDeUso {
  constructor(@Inject(RECARGAS_PLATAFORMA) private readonly recargas: RecargasPlataformaPorta) {}

  executar(entrada: {
    organizacaoId?: string;
    status?: StatusRecargaPlataforma;
    de?: string;
    ate?: string;
    pagina: number;
    tamanho: number;
  }): Promise<Pagina<RecargaPlataforma>> {
    return this.recargas.listar({
      ...periodoDosDias(entrada.de, entrada.ate),
      ...(entrada.organizacaoId === undefined ? {} : { organizacaoId: entrada.organizacaoId }),
      ...(entrada.status === undefined ? {} : { status: entrada.status }),
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
    });
  }
}
