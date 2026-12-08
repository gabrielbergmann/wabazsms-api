import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { PedidosErros } from '../../dominio/pedidos.erros';
import {
  CARTEIRA_PEDIDOS,
  type CarteiraPedidosPorta,
  type EstornoCarteira,
} from '../portas/carteira.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { MontadorPedidos, type PedidoDetalhe } from './pedido-visao';
import { RegistrosPedido } from './registros-pedido';

export interface EntradaEstornarPedido {
  pedidoId: string;
  /** Quando informada, o pedido precisa ser dela (senão 404; spec 010, ADR-005). */
  organizacaoId?: string;
  motivo: string;
  /** Padrão: tudo o que ainda pode ser estornado. */
  valorCentavos?: number;
  autorUsuarioId: string;
  ip?: string;
  rastreio?: string;
}

/** Detalhe do pedido estornado, com o lançamento e o saldo disponível da carteira. */
export interface PedidoEstornado extends PedidoDetalhe {
  estornoCarteira: EstornoCarteira;
}

/**
 * RF29 (HU08; rota na 010; ADR-010): estorno manual de um pedido com valor capturado. Com a
 * spec 010 (ADR-004), um ou vários estornos que somam até o capturado. O status não muda; o
 * pedido guarda o total e o horário do último e ganha `ESTORNADO` na linha do tempo.
 * Auditoria `pedido.estornado` (a carteira audita `carteira.estorno`).
 */
@Injectable()
export class EstornarPedidoCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(CARTEIRA_PEDIDOS) private readonly carteira: CarteiraPedidosPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly registros: RegistrosPedido,
    private readonly montador: MontadorPedidos,
  ) {}

  async executar(entrada: EntradaEstornarPedido): Promise<PedidoEstornado> {
    const { pedido: estornado, estornoCarteira } = await this.transacao.emTransacao(async () => {
      const pedido = await this.pedidos.bloquearPorId(entrada.pedidoId);
      if (
        pedido === null ||
        (entrada.organizacaoId !== undefined && pedido.organizacaoId !== entrada.organizacaoId)
      ) {
        throw PedidosErros.naoEncontrado(entrada.pedidoId);
      }
      const valor =
        entrada.valorCentavos === undefined
          ? pedido.valorEstornavel
          : Dinheiro.deCentavosNumero(entrada.valorCentavos);
      pedido.registrarEstorno(valor, this.relogio.agora());
      const resultado = await this.carteira.estornar({
        organizacaoId: pedido.organizacaoId,
        pedidoId: pedido.id,
        valor,
        motivo: entrada.motivo,
        autorUsuarioId: entrada.autorUsuarioId,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
      });
      await this.auditoria.registrar({
        acao: 'pedido.estornado',
        atorTipo: 'USUARIO',
        atorId: entrada.autorUsuarioId,
        organizacaoId: pedido.organizacaoId,
        recursoTipo: 'pedido',
        recursoId: pedido.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { motivo: entrada.motivo, valorCentavos: valor.centavos.toString() },
      });
      await this.registros.gravar(pedido);
      return { pedido, estornoCarteira: resultado };
    });
    return { ...(await this.montador.detalhe(estornado)), estornoCarteira };
  }
}
