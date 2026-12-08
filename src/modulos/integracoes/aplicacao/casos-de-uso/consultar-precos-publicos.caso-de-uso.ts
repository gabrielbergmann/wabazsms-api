import { Inject, Injectable } from '@nestjs/common';
import type { PrecoPublico } from '../contratos-publicos';
import {
  PEDIDOS_INTEGRACOES,
  type PedidosIntegracoesPorta,
} from '../portas/pedidos-integracoes.porta';

/** RF14: preço e disponibilidade por nível (qualquer chave válida). */
@Injectable()
export class ConsultarPrecosPublicosCasoDeUso {
  constructor(@Inject(PEDIDOS_INTEGRACOES) private readonly pedidos: PedidosIntegracoesPorta) {}

  async executar(): Promise<{ itens: PrecoPublico[] }> {
    return { itens: await this.pedidos.precos() };
  }
}
