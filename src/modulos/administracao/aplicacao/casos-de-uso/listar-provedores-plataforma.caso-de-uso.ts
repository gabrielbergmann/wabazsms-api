import { Inject, Injectable } from '@nestjs/common';
import {
  PROVEDORES_PLATAFORMA,
  type ProvedorPlataforma,
  type ProvedoresPlataformaPorta,
} from '../portas/provedores-plataforma.porta';

/** Provedores com ativo, prioridade, saldo, roteamento e taxa de entrega (RF06). */
@Injectable()
export class ListarProvedoresPlataformaCasoDeUso {
  constructor(
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
  ) {}

  executar(): Promise<ProvedorPlataforma[]> {
    return this.provedores.listar();
  }
}
