import { Inject, Injectable } from '@nestjs/common';
import type { NivelPedido } from '../../dominio/nivel';
import type { StatusPedido } from '../../dominio/pedido.entidade';
import { PedidosErros } from '../../dominio/pedidos.erros';
import type { AtivacaoWabaPedido } from '../../dominio/pedidos.eventos';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';

/** Pedido para os módulos `meta` (007) e `integracoes` (009), com o código. */
export interface PedidoInterno {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  chaveApiId: string | null;
  nivel: NivelPedido;
  status: StatusPedido;
  precoCentavos: bigint;
  numeroTelefone: string | null;
  codigoRecebido: string | null;
  codigoRecebidoEm: Date | null;
  janelaExpiraEm: Date;
  tentativaAtual: number;
  ativacaoWaba: AtivacaoWabaPedido | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Consulta interna do pedido (contrato da spec 006 com a 007 e a 009); sem dados de fornecedor. */
@Injectable()
export class ConsultarPedidoInternoCasoDeUso {
  constructor(@Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio) {}

  async executar(entrada: { pedidoId: string }): Promise<PedidoInterno> {
    const pedido = await this.pedidos.buscarPorId(entrada.pedidoId);
    if (pedido === null) throw PedidosErros.naoEncontrado(entrada.pedidoId);
    const dados = pedido.paraProps();
    return {
      id: dados.id,
      organizacaoId: dados.organizacaoId,
      usuarioId: dados.usuarioId,
      chaveApiId: dados.chaveApiId,
      nivel: dados.nivel,
      status: dados.status,
      precoCentavos: dados.preco.centavos,
      numeroTelefone: dados.numeroTelefone,
      codigoRecebido: dados.codigoRecebido,
      codigoRecebidoEm: dados.codigoRecebidoEm,
      janelaExpiraEm: dados.janelaExpiraEm,
      tentativaAtual: dados.tentativaAtualOrdem,
      ativacaoWaba: dados.ativacaoWaba,
      criadoEm: dados.criadoEm,
      atualizadoEm: dados.atualizadoEm,
    };
  }
}
