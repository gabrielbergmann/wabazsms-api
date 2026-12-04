import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import type { ModeloEmail } from '../../dominio/modelos-email';
import { FILA_EMAIL, type FilaEmailPorta } from '../portas/fila-email.porta';
import { contextoCifraEmail, idTarefaEmail } from './contexto-cifra-email';

export interface EntradaEnfileirarEmail {
  modelo: ModeloEmail;
  para: string;
  /** Id do fato que gerou o e-mail (token, evento): compõe o `jobId`. */
  idAssunto: string;
  parametros: Record<string, string>;
  /** Vão cifrados no job (ADR-011 da spec 002): links com token. */
  parametrosSensiveis?: Record<string, string>;
}

/**
 * Enfileira um e-mail transacional depois do commit da transação corrente (ou já, sem
 * transação). Os parâmetros sensíveis são cifrados com o `Cifrador` da fundação.
 */
@Injectable()
export class EnfileirarEmailCasoDeUso {
  constructor(
    @Inject(FILA_EMAIL) private readonly fila: FilaEmailPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  executar(entrada: EntradaEnfileirarEmail): Promise<void> {
    const idTarefa = idTarefaEmail(entrada.modelo, entrada.idAssunto);
    const sensiveis = entrada.parametrosSensiveis;
    const sensiveisCifrados =
      sensiveis === undefined
        ? null
        : this.cifrador.cifrar(JSON.stringify(sensiveis), contextoCifraEmail(idTarefa));
    this.transacao.aposConfirmar(() =>
      this.fila.adicionar(idTarefa, {
        modelo: entrada.modelo,
        para: entrada.para,
        parametros: entrada.parametros,
        sensiveisCifrados,
      }),
    );
    return Promise.resolve();
  }
}
