import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { PagamentosErros } from '../../dominio/pagamentos.erros';
import { OPCOES_PAGAMENTOS, type OpcoesPagamentos } from '../opcoes-pagamentos';
import { FILA_CONCILIACAO, type FilaConciliacaoPorta } from '../portas/fila-conciliacao.porta';
import { PIX_SIMULADO, type PixSimuladoPorta } from '../portas/pix-simulado.porta';
import { RECARGA_REPOSITORIO, type RecargaRepositorio } from '../portas/recarga.repositorio';

export interface EntradaSimularPagamento {
  recargaId: string;
  organizacaoId: string;
  /** Padrão: o valor da recarga; outro valor testa a divergência (RF26). */
  valorPago?: Dinheiro;
}

/**
 * RF30 (fluxo 6, ADR-010): só com o Pix simulado. Marca a cobrança como paga no Redis e
 * enfileira a mesma conciliação do webhook.
 */
@Injectable()
export class SimularPagamentoCasoDeUso {
  constructor(
    @Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio,
    @Inject(PIX_SIMULADO) private readonly pix: PixSimuladoPorta,
    @Inject(FILA_CONCILIACAO) private readonly fila: FilaConciliacaoPorta,
    @Inject(OPCOES_PAGAMENTOS) private readonly opcoes: OpcoesPagamentos,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaSimularPagamento): Promise<void> {
    if (this.opcoes.adaptador !== 'SIMULADO') throw PagamentosErros.simulacaoIndisponivel();
    const recarga = await this.recargas.buscarPorId(entrada.recargaId);
    if (recarga?.organizacaoId !== entrada.organizacaoId) {
      throw PagamentosErros.recargaNaoEncontrada();
    }
    if (recarga.adaptador !== 'SIMULADO') throw PagamentosErros.simulacaoIndisponivel();
    const referencia = recarga.referenciaGateway;
    if (recarga.status !== 'PENDENTE' || referencia === null) {
      throw PagamentosErros.recargaNaoPendente();
    }
    if (!(await this.pix.pagar(referencia, entrada.valorPago ?? recarga.valor))) {
      throw PagamentosErros.recargaNaoPendente();
    }
    await this.fila.conciliar(referencia, `simulacao-${String(this.relogio.agora().getTime())}`);
  }
}
