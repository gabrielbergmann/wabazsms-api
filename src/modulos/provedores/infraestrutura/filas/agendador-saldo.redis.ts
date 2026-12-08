import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import type { AgendadorSaldoPorta } from '../../aplicacao/portas/agendador-saldo.porta';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { FILA_PROVEDORES_SALDO, TAREFA_ATUALIZAR_SALDOS } from './filas-provedores';

/** Recorte da `Queue` do BullMQ usado aqui. */
export interface FilaSaldo {
  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown>;
}

/**
 * Enfileira a leitura do saldo de um provedor (spec 010, RF09); o `SaldoProvedoresProcessador`
 * chama a atualização com `{ codigo }`. Sem `jobId` fixo: cada pedido manual é uma leitura nova.
 */
@Injectable()
export class AgendadorSaldoBullmq implements AgendadorSaldoPorta {
  constructor(@InjectQueue(FILA_PROVEDORES_SALDO) private readonly fila: FilaSaldo) {}

  async solicitarAtualizacao(codigo: CodigoProvedor): Promise<void> {
    await this.fila.add(
      TAREFA_ATUALIZAR_SALDOS,
      { codigo },
      { attempts: 1, removeOnComplete: true, removeOnFail: 100 },
    );
  }
}
