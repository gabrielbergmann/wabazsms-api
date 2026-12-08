import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_PEDIDOS, type OpcoesPedidos } from '../opcoes-pedidos';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';

const UM_DIA_MS = 86_400_000;

/** RF30 (RF-PED-13): uma vez por dia, apaga o código recebido há mais de 30 dias. */
@Injectable()
export class LimparCodigosPedidosCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PEDIDOS) private readonly opcoes: OpcoesPedidos,
  ) {}

  async executar(): Promise<{ apagados: number }> {
    const agora = this.relogio.agora();
    const limite = new Date(agora.getTime() - this.opcoes.retencaoCodigoDias * UM_DIA_MS);
    return { apagados: await this.pedidos.apagarCodigosRecebidosAntesDe(limite, agora) };
  }
}
