import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { GerenciadorTransacao } from '../../aplicacao/gerenciador-transacao.porta';
import type { Prisma } from './gerado/client';
import { PrismaServico } from './prisma.servico';

/** Cliente que os repositórios usam: o da transação corrente ou o cliente base. */
export type ClientePrisma = Prisma.TransactionClient;

interface AcaoPosterior {
  acao: () => void | Promise<void>;
  chave: string | undefined;
}

interface EstadoTransacao {
  cliente: Prisma.TransactionClient;
  aposConfirmar: AcaoPosterior[];
}

/**
 * Gerenciador de transação reentrante (ADR-001.6 da spec 001). Guarda o cliente da transação
 * num AsyncLocalStorage; chamadas aninhadas participam da externa.
 */
@Injectable()
export class TransacaoPrisma implements GerenciadorTransacao {
  private readonly armazenamento = new AsyncLocalStorage<EstadoTransacao>();

  constructor(
    private readonly prisma: PrismaServico,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TransacaoPrisma.name);
  }

  /** Cliente da transação corrente, ou o cliente base fora de transação. */
  get cliente(): ClientePrisma {
    return this.armazenamento.getStore()?.cliente ?? this.prisma;
  }

  async emTransacao<T>(operacao: () => Promise<T>): Promise<T> {
    if (this.armazenamento.getStore() !== undefined) {
      return operacao();
    }
    const aposConfirmar: EstadoTransacao['aposConfirmar'] = [];
    const resultado = await this.prisma.$transaction((cliente) =>
      this.armazenamento.run({ cliente, aposConfirmar }, operacao),
    );
    for (const { acao } of aposConfirmar) {
      await this.executarSemPropagar(acao);
    }
    return resultado;
  }

  aposConfirmar(acao: () => void | Promise<void>, chave?: string): void {
    const estado = this.armazenamento.getStore();
    if (estado === undefined) {
      void this.executarSemPropagar(acao);
      return;
    }
    const existente =
      chave === undefined ? undefined : estado.aposConfirmar.find((item) => item.chave === chave);
    if (existente === undefined) {
      estado.aposConfirmar.push({ acao, chave });
      return;
    }
    existente.acao = acao;
  }

  /** A transação já confirmou: falha numa ação posterior é registrada, não desfaz nada. */
  private async executarSemPropagar(acao: () => void | Promise<void>): Promise<void> {
    try {
      await acao();
    } catch (erro) {
      this.logger.error({ err: erro }, 'falha em acao apos confirmar transacao');
    }
  }
}
