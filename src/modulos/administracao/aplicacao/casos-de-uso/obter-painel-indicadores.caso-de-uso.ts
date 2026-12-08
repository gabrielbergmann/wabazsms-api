import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { margemDoPeriodo, receitaLiquida, somar } from '../../dominio/indicadores';
import { type Periodo, periodoDoPainel } from '../../dominio/periodo';
import { STATUS_PEDIDO_EM_ANDAMENTO } from '../contratos-plataforma';
import {
  CARTEIRA_PLATAFORMA,
  type CarteiraPlataformaPorta,
  type ResumoFinanceiroPlataforma,
} from '../portas/carteira-plataforma.porta';
import {
  PEDIDOS_PLATAFORMA,
  type PedidosPlataformaPorta,
} from '../portas/pedidos-plataforma.porta';
import {
  type CotacaoPlataforma,
  type IndicadoresProvedorPlataforma,
  PROVEDORES_PLATAFORMA,
  type ProvedorPlataforma,
  type ProvedoresPlataformaPorta,
} from '../portas/provedores-plataforma.porta';
import {
  RECARGAS_PLATAFORMA,
  type RecargasPlataformaPorta,
} from '../portas/recargas-plataforma.porta';

export interface ProvedorNoPainel extends IndicadoresProvedorPlataforma {
  ativo: boolean;
  foraDoRoteamentoAte: Date | null;
  saldo: ProvedorPlataforma['saldo'];
}

export interface PainelIndicadores {
  periodo: Periodo;
  financeiro: ResumoFinanceiroPlataforma & {
    receitaLiquida: Dinheiro;
    custoProvedores: Dinheiro;
    margem: Dinheiro;
    margemBps: number;
  };
  pedidos: {
    total: number;
    concluidos: number;
    expirados: number;
    cancelados: number;
    emAndamento: number;
  };
  recargas: { quantidade: number; valor: Dinheiro };
  provedores: ProvedorNoPainel[];
  cotacaoDolar: CotacaoPlataforma;
}

/**
 * RF29 e RF30 (ADR-007): indicadores de um período (padrão 30 dias, máximo 366) calculados na
 * consulta a partir dos lançamentos e das tentativas gravados (fonte única, sem tabela própria):
 * receitas, estornos, custo dos provedores, margem, ajustes, pedidos por status, recargas,
 * provedores e cotação vigente.
 */
@Injectable()
export class ObterPainelIndicadoresCasoDeUso {
  constructor(
    @Inject(CARTEIRA_PLATAFORMA) private readonly carteira: CarteiraPlataformaPorta,
    @Inject(PEDIDOS_PLATAFORMA) private readonly pedidos: PedidosPlataformaPorta,
    @Inject(RECARGAS_PLATAFORMA) private readonly recargas: RecargasPlataformaPorta,
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: { de?: Date; ate?: Date }): Promise<PainelIndicadores> {
    const periodo = periodoDoPainel({ ...entrada, agora: this.relogio.agora() });
    const [financeiro, contagem, recargas, indicadores, provedores, cotacaoDolar] =
      await Promise.all([
        this.carteira.resumirPeriodo(periodo),
        this.pedidos.resumirPeriodo(periodo),
        this.recargas.resumirPeriodo(periodo),
        this.provedores.resumirPeriodo(periodo),
        this.provedores.listar(),
        this.provedores.cotacaoVigente(),
      ]);
    const custoProvedores = somar(indicadores.map((provedor) => provedor.custo));
    const { margem, margemBps } = margemDoPeriodo({
      receitaPedidos: financeiro.receitaPedidos,
      estornosPedidos: financeiro.estornosPedidos,
      custoProvedores,
    });
    const porCodigo = new Map(provedores.map((provedor) => [provedor.codigo, provedor]));
    return {
      periodo,
      financeiro: {
        ...financeiro,
        receitaLiquida: receitaLiquida(financeiro),
        custoProvedores,
        margem,
        margemBps,
      },
      pedidos: {
        total: contagem.total,
        concluidos: contagem.porStatus.CONCLUIDO,
        expirados: contagem.porStatus.EXPIRADO,
        cancelados: contagem.porStatus.CANCELADO,
        emAndamento: STATUS_PEDIDO_EM_ANDAMENTO.reduce(
          (total, status) => total + contagem.porStatus[status],
          0,
        ),
      },
      recargas,
      provedores: indicadores.map((indicador) => {
        const provedor = porCodigo.get(indicador.codigo);
        return {
          ...indicador,
          ativo: provedor?.ativo ?? false,
          foraDoRoteamentoAte: provedor?.foraDoRoteamentoAte ?? null,
          saldo: provedor?.saldo ?? null,
        };
      }),
      cotacaoDolar,
    };
  }
}
