import { Inject, Injectable } from '@nestjs/common';
import {
  PEDIDOS_PLATAFORMA,
  type PedidosPlataformaPorta,
  type PrecoNivelPlataforma,
} from '../portas/pedidos-plataforma.porta';

/** Preço de cada nível, nulo quando não configurado, com data e autor (RF10). */
@Injectable()
export class ListarPrecosNiveisPlataformaCasoDeUso {
  constructor(@Inject(PEDIDOS_PLATAFORMA) private readonly pedidos: PedidosPlataformaPorta) {}

  executar(): Promise<PrecoNivelPlataforma[]> {
    return this.pedidos.precosNiveis();
  }
}
