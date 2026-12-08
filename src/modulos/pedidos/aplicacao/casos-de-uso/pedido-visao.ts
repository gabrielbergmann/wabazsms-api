import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { descreverEventoPedido, type TipoEventoPedido } from '../../dominio/evento-pedido';
import type { OrigemPedido, Pedido, PropsPedido } from '../../dominio/pedido.entidade';
import { OPCOES_PEDIDOS, type OpcoesPedidos } from '../opcoes-pedidos';
import {
  EVENTO_PEDIDO_REPOSITORIO,
  type EventoPedidoRepositorio,
} from '../portas/evento-pedido.repositorio';
import { USUARIOS_PEDIDOS, type UsuariosPedidosPorta } from '../portas/usuarios.porta';

export interface EtapaLinhaDoTempo {
  tipo: TipoEventoPedido;
  ocorridoEm: Date;
  descricao: string;
}

export interface CriadoPor {
  usuarioId: string;
  nome: string;
}

/** Pedido na listagem (RF23). */
export interface PedidoResumo {
  dados: PropsPedido;
  criadoPor: CriadoPor;
  origem: OrigemPedido;
  /** Preço quando capturado, senão zero (margem na plataforma, spec 010, RF21). */
  valorCapturado: Dinheiro;
}

/** Pedido no detalhe (RF22), sem nome nem custo de fornecedor (RNF05). */
export interface PedidoDetalhe extends PedidoResumo {
  podeCancelar: boolean;
  podeSolicitarNovoSms: boolean;
  linhaDoTempo: EtapaLinhaDoTempo[];
}

/** Monta as visões do pedido com o nome de quem criou e a linha do tempo descrita. */
@Injectable()
export class MontadorPedidos {
  constructor(
    @Inject(EVENTO_PEDIDO_REPOSITORIO) private readonly eventos: EventoPedidoRepositorio,
    @Inject(USUARIOS_PEDIDOS) private readonly usuarios: UsuariosPedidosPorta,
    @Inject(OPCOES_PEDIDOS) private readonly opcoes: OpcoesPedidos,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async detalhe(pedido: Pedido): Promise<PedidoDetalhe> {
    const [eventos, nomes] = await Promise.all([
      this.eventos.listarDoPedido(pedido.id),
      this.usuarios.nomes([pedido.usuarioId]),
    ]);
    const agora = this.relogio.agora();
    const linhaDoTempo = [...eventos]
      .sort((a, b) => a.ocorridoEm.getTime() - b.ocorridoEm.getTime())
      .map((evento) => ({
        tipo: evento.tipo,
        ocorridoEm: evento.ocorridoEm,
        descricao: descreverEventoPedido(evento),
      }));
    return {
      ...resumo(pedido, nomes),
      podeCancelar: pedido.podeCancelar(agora),
      podeSolicitarNovoSms: pedido.podeSolicitarNovoSms(
        agora,
        this.opcoes.novoSmsIntervaloSegundos,
      ),
      linhaDoTempo,
    };
  }

  async resumos(pedidos: readonly Pedido[]): Promise<PedidoResumo[]> {
    const nomes = await this.usuarios.nomes(pedidos.map((pedido) => pedido.usuarioId));
    return pedidos.map((pedido) => resumo(pedido, nomes));
  }
}

function resumo(pedido: Pedido, nomes: Map<string, string>): PedidoResumo {
  return {
    dados: pedido.paraProps(),
    criadoPor: { usuarioId: pedido.usuarioId, nome: nomes.get(pedido.usuarioId) ?? '' },
    origem: pedido.origem,
    valorCapturado: pedido.valorCapturado,
  };
}
