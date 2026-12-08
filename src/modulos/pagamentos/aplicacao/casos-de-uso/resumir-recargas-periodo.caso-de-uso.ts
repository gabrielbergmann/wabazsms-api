import { Inject, Injectable } from '@nestjs/common';
import {
  RECARGA_REPOSITORIO,
  type RecargaRepositorio,
  type ResumoRecargas,
} from '../portas/recarga.repositorio';

/** Recargas confirmadas em `[inicio, fim)`: quantidade e valor (painel da plataforma, spec 010). */
@Injectable()
export class ResumirRecargasPeriodoCasoDeUso {
  constructor(@Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio) {}

  executar(entrada: { inicio: Date; fim: Date }): Promise<ResumoRecargas> {
    return this.recargas.resumirConfirmadas(entrada.inicio, entrada.fim);
  }
}
