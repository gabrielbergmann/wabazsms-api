import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import {
  ListarRecargasCasoDeUso,
  type PaginaRecargas,
} from '../../../pagamentos/aplicacao/casos-de-uso/listar-recargas.caso-de-uso';
import { ResumirRecargasPeriodoCasoDeUso } from '../../../pagamentos/aplicacao/casos-de-uso/resumir-recargas-periodo.caso-de-uso';
import type { Pagina } from '../../aplicacao/contratos-plataforma';
import type {
  FiltroRecargasPlataforma,
  RecargaPlataforma,
  RecargasPlataformaPorta,
} from '../../aplicacao/portas/recargas-plataforma.porta';
import type { Periodo } from '../../dominio/periodo';

type Recarga = PaginaRecargas['itens'][number];

/** Recarga sem os dados do Pix (copia e cola, QR e link). */
export function recargaPlataforma(recarga: Recarga): RecargaPlataforma {
  const props = recarga.paraProps();
  return {
    id: props.id,
    organizacaoId: props.organizacaoId,
    usuarioId: props.usuarioId,
    valor: props.valor,
    status: props.status,
    adaptador: props.adaptador,
    expiraEm: props.expiraEm,
    confirmadaEm: props.confirmadaEm,
    valorPago: props.valorPago,
    criadoEm: props.criadoEm,
  };
}

/** Recargas pelos casos de uso exportados da 004. */
@Injectable()
export class RecargasPlataformaAdaptador implements RecargasPlataformaPorta {
  constructor(
    private readonly listarRecargas: ListarRecargasCasoDeUso,
    private readonly resumirRecargas: ResumirRecargasPeriodoCasoDeUso,
  ) {}

  async listar(filtro: FiltroRecargasPlataforma): Promise<Pagina<RecargaPlataforma>> {
    const pagina = await this.listarRecargas.executar({
      organizacaoId: filtro.organizacaoId ?? null,
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
      ...(filtro.inicio === undefined ? {} : { inicio: filtro.inicio }),
      ...(filtro.fim === undefined ? {} : { fim: filtro.fim }),
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
    });
    return { ...pagina, itens: pagina.itens.map(recargaPlataforma) };
  }

  async resumirPeriodo(periodo: Periodo): Promise<{ quantidade: number; valor: Dinheiro }> {
    const resumo = await this.resumirRecargas.executar(periodo);
    return { quantidade: resumo.quantidade, valor: Dinheiro.deCentavos(resumo.valorCentavos) };
  }
}
