import { Inject, Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { margemDoPedido } from '../../dominio/indicadores';
import type { Pagina } from '../contratos-plataforma';
import {
  ORGANIZACOES_PLATAFORMA,
  type OrganizacoesPlataformaPorta,
} from '../portas/organizacoes-plataforma.porta';
import {
  type FiltroPedidosPlataforma,
  PEDIDOS_PLATAFORMA,
  type PedidoPlataforma,
  type PedidosPlataformaPorta,
} from '../portas/pedidos-plataforma.porta';
import {
  PROVEDORES_PLATAFORMA,
  type ProvedoresPlataformaPorta,
  type ResumoTentativasPedido,
} from '../portas/provedores-plataforma.porta';

/** Pedido na listagem da plataforma (RF21): valores, custo dos provedores e margem. */
export interface PedidoPlataformaResumo {
  pedido: PedidoPlataforma;
  organizacao: { id: string; nome: string };
  custo: Dinheiro;
  margem: Dinheiro;
  tentativas: number;
  provedorFinal: ResumoTentativasPedido['provedorFinal'];
}

const SEM_TENTATIVAS: ResumoTentativasPedido = {
  tentativas: 0,
  custo: Dinheiro.zero(),
  provedorFinal: null,
};

/**
 * RF21: pedidos de todas as organizações com filtros de organização, status, nível e período,
 * com preço, custo cobrado pelos provedores e margem por pedido (capturado − estornos − custo).
 */
@Injectable()
export class ListarPedidosPlataformaCasoDeUso {
  constructor(
    @Inject(PEDIDOS_PLATAFORMA) private readonly pedidos: PedidosPlataformaPorta,
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
  ) {}

  async executar(filtro: FiltroPedidosPlataforma): Promise<Pagina<PedidoPlataformaResumo>> {
    const pagina = await this.pedidos.listar(filtro);
    const ids = pagina.itens.map((pedido) => pedido.id);
    const organizacaoIds = [...new Set(pagina.itens.map((pedido) => pedido.organizacaoId))];
    const [tentativas, nomes] = await Promise.all([
      ids.length === 0
        ? Promise.resolve(new Map<string, ResumoTentativasPedido>())
        : this.provedores.resumirPorPedidos(ids),
      this.organizacoes.nomes(organizacaoIds),
    ]);
    return {
      ...pagina,
      itens: pagina.itens.map((pedido) => {
        const resumo = tentativas.get(pedido.id) ?? SEM_TENTATIVAS;
        return {
          pedido,
          organizacao: { id: pedido.organizacaoId, nome: nomes.get(pedido.organizacaoId) ?? '' },
          custo: resumo.custo,
          margem: margemDoPedido({
            capturado: pedido.capturado,
            estornado: pedido.estornado,
            custo: resumo.custo,
          }),
          tentativas: resumo.tentativas,
          provedorFinal: resumo.provedorFinal,
        };
      }),
    };
  }
}
