import { Inject, Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { margemDoPedido } from '../../dominio/indicadores';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import {
  CARTEIRA_PLATAFORMA,
  type CarteiraPlataformaPorta,
  type LancamentoPlataforma,
} from '../portas/carteira-plataforma.porta';
import {
  type AtivacaoWabaPlataforma,
  INTEGRACOES_PLATAFORMA,
  type IntegracoesPlataformaPorta,
} from '../portas/integracoes-plataforma.porta';
import {
  ORGANIZACOES_PLATAFORMA,
  type OrganizacoesPlataformaPorta,
} from '../portas/organizacoes-plataforma.porta';
import {
  PEDIDOS_PLATAFORMA,
  type PedidoPlataformaDetalhe,
  type PedidosPlataformaPorta,
} from '../portas/pedidos-plataforma.porta';
import {
  PROVEDORES_PLATAFORMA,
  type ProvedoresPlataformaPorta,
  type ResumoTentativasPedido,
  type TentativaPlataforma,
} from '../portas/provedores-plataforma.porta';

export interface PedidoPlataformaCompleto {
  pedido: PedidoPlataformaDetalhe;
  organizacao: { id: string; nome: string };
  tentativas: TentativaPlataforma[];
  lancamentos: LancamentoPlataforma[];
  ativacaoWaba: AtivacaoWabaPlataforma | null;
  /** Custo cobrado pelos provedores (mesma regra da listagem e do painel). */
  custo: Dinheiro;
  margem: Dinheiro;
  provedorFinal: ResumoTentativasPedido['provedorFinal'];
}

/**
 * RF21: um pedido com tentativas (provedor, operadora, custos, cotação, horários e resultado),
 * lançamentos, estornos e ativação na WABA, sem o código recebido nem o texto do SMS.
 * Inexistente: `PLATAFORMA_PEDIDO_NAO_ENCONTRADO`.
 */
@Injectable()
export class ObterPedidoPlataformaCasoDeUso {
  constructor(
    @Inject(PEDIDOS_PLATAFORMA) private readonly pedidos: PedidosPlataformaPorta,
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
    @Inject(CARTEIRA_PLATAFORMA) private readonly carteira: CarteiraPlataformaPorta,
    @Inject(INTEGRACOES_PLATAFORMA) private readonly integracoes: IntegracoesPlataformaPorta,
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
  ) {}

  async executar(entrada: { pedidoId: string }): Promise<PedidoPlataformaCompleto> {
    const pedido = await this.pedidos.obter(entrada.pedidoId);
    if (pedido === null) throw PlataformaErros.pedidoNaoEncontrado();
    const [tentativas, resumos, lancamentos, ativacaoWaba, nomes] = await Promise.all([
      this.provedores.tentativasDoPedido(pedido.id),
      this.provedores.resumirPorPedidos([pedido.id]),
      this.carteira.lancamentosDoPedido(pedido.organizacaoId, pedido.id),
      this.integracoes.ativacaoDoPedido(pedido.organizacaoId, pedido.id),
      this.organizacoes.nomes([pedido.organizacaoId]),
    ]);
    const custo = resumos.get(pedido.id)?.custo ?? Dinheiro.zero();
    return {
      pedido,
      organizacao: { id: pedido.organizacaoId, nome: nomes.get(pedido.organizacaoId) ?? '' },
      tentativas,
      lancamentos,
      ativacaoWaba,
      custo,
      margem: margemDoPedido({ capturado: pedido.capturado, estornado: pedido.estornado, custo }),
      provedorFinal: resumos.get(pedido.id)?.provedorFinal ?? null,
    };
  }
}
