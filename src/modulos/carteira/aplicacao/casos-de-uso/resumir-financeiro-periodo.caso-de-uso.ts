import { Inject, Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import {
  LANCAMENTO_REPOSITORIO,
  type LancamentoRepositorio,
  type SomaLancamentos,
} from '../portas/lancamento.repositorio';

/** Totais do livro-caixa num período (painel da plataforma, spec 010, RF29 e RF30). */
export interface ResumoFinanceiroPeriodo {
  /** Capturas com referência `PEDIDO`. */
  receitaPedidos: Dinheiro;
  /** Capturas com referência `LANDING_PUBLICACAO`. */
  receitaLandings: Dinheiro;
  /** Todos os `ESTORNO`. */
  estornos: Dinheiro;
  /** `ESTORNO` com referência `PEDIDO` (entra na margem). */
  estornosPedidos: Dinheiro;
  ajustesCredito: Dinheiro;
  ajustesDebito: Dinheiro;
}

function somar(somas: readonly SomaLancamentos[], filtro: (soma: SomaLancamentos) => boolean) {
  return somas.filter(filtro).reduce((total, soma) => total.somar(soma.total), Dinheiro.zero());
}

/**
 * Soma os lançamentos criados em `[inicio, fim)` numa consulta agregada, sem tabela de
 * indicadores (fonte única, ADR-007 da spec 010).
 */
@Injectable()
export class ResumirFinanceiroPeriodoCasoDeUso {
  constructor(
    @Inject(LANCAMENTO_REPOSITORIO) private readonly lancamentos: LancamentoRepositorio,
  ) {}

  async executar(entrada: { inicio: Date; fim: Date }): Promise<ResumoFinanceiroPeriodo> {
    const somas = await this.lancamentos.somarPeriodo(entrada.inicio, entrada.fim);
    return {
      receitaPedidos: somar(somas, (s) => s.tipo === 'CAPTURA' && s.referenciaTipo === 'PEDIDO'),
      receitaLandings: somar(
        somas,
        (s) => s.tipo === 'CAPTURA' && s.referenciaTipo === 'LANDING_PUBLICACAO',
      ),
      estornos: somar(somas, (s) => s.tipo === 'ESTORNO'),
      estornosPedidos: somar(somas, (s) => s.tipo === 'ESTORNO' && s.referenciaTipo === 'PEDIDO'),
      ajustesCredito: somar(somas, (s) => s.tipo === 'AJUSTE' && s.credito),
      ajustesDebito: somar(somas, (s) => s.tipo === 'AJUSTE' && !s.credito),
    };
  }
}
