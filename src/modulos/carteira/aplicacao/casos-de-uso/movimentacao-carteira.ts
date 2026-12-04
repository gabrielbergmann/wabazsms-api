import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type {
  Carteira,
  ContextoMovimento,
  ResultadoMovimento,
} from '../../dominio/carteira.entidade';
import type { AutorLancamento, Lancamento } from '../../dominio/lancamento.entidade';
import type { ReferenciaLancamento } from '../../dominio/referencia-lancamento';
import { CARTEIRA_REPOSITORIO, type CarteiraRepositorio } from '../portas/carteira.repositorio';
import {
  LANCAMENTO_REPOSITORIO,
  type LancamentoRepositorio,
} from '../portas/lancamento.repositorio';

/** Contrato comum dos casos de uso de dinheiro exportados (spec 004, "Contrato dos casos de uso"). */
export interface SaidaMovimento {
  lancamentoIds: string[];
  saldoDisponivel: Dinheiro;
  saldoReservado: Dinheiro;
}

export interface EntradaMovimento {
  organizacaoId: string;
  referencia: ReferenciaLancamento;
  autor: AutorLancamento;
}

export type Operacao = (
  carteira: Carteira,
  daReferencia: readonly Lancamento[],
  contexto: ContextoMovimento,
) => ResultadoMovimento;

/**
 * Fluxo 1 da spec 004, comum a toda movimentação: transação (participa da corrente) → carteira
 * bloqueada (criada se preciso) → lançamentos da referência → domínio decide → insere → um só
 * `carteira.atualizada` por carteira e transação, depois do commit, com o saldo final (RF12).
 */
@Injectable()
export class MovimentacaoCarteira {
  constructor(
    @Inject(CARTEIRA_REPOSITORIO) private readonly carteiras: CarteiraRepositorio,
    @Inject(LANCAMENTO_REPOSITORIO) private readonly lancamentos: LancamentoRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(PUBLICADOR_TEMPO_REAL) private readonly tempoReal: PublicadorTempoReal,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  /** `registrar` roda na mesma transação, com os lançamentos novos (ex.: auditoria). */
  movimentar(
    entrada: EntradaMovimento,
    operacao: Operacao,
    registrar?: (novos: readonly Lancamento[]) => Promise<void>,
  ): Promise<SaidaMovimento> {
    return this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const carteira = await this.carteiras.obterOuCriarBloqueada(
        entrada.organizacaoId,
        this.geradorId.gerar(),
        agora,
      );
      const daReferencia = await this.lancamentos.daReferencia(entrada.referencia);
      const resultado = operacao(carteira, daReferencia, {
        autor: entrada.autor,
        agora,
        gerarId: () => this.geradorId.gerar(),
      });
      if (resultado.novos.length > 0) {
        await this.lancamentos.inserir(resultado.novos);
        if (registrar !== undefined) await registrar(resultado.novos);
        this.publicarSaldo(carteira);
      }
      return {
        lancamentoIds: resultado.lancamentos.map((lancamento) => lancamento.id),
        saldoDisponivel: carteira.saldoDisponivel,
        saldoReservado: carteira.saldoReservado,
      };
    });
  }

  private publicarSaldo(carteira: Carteira): void {
    const organizacaoId = carteira.organizacaoId;
    const dados = {
      id: carteira.id,
      saldoDisponivelCentavos: carteira.saldoDisponivel.centavosComoNumero(),
      saldoReservadoCentavos: carteira.saldoReservado.centavosComoNumero(),
    };
    this.transacao.aposConfirmar(
      () => this.tempoReal.publicar(organizacaoId, { tipo: 'carteira.atualizada', dados }),
      `carteira.atualizada:${carteira.id}`,
    );
  }
}
