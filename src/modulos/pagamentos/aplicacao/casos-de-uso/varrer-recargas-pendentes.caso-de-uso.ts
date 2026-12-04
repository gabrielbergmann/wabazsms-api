import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_PAGAMENTOS, type OpcoesPagamentos } from '../opcoes-pagamentos';
import { FILA_CONCILIACAO, type FilaConciliacaoPorta } from '../portas/fila-conciliacao.porta';
import { RECARGA_REPOSITORIO, type RecargaRepositorio } from '../portas/recarga.repositorio';

/** Até 500 recargas por varredura (fluxo 5). */
export const LIMITE_VARREDURA = 500;
/** Sem referência há mais de 2 min: recuperar a cobrança (RF28). */
export const SEM_REFERENCIA_APOS_MS = 2 * 60 * 1000;

/**
 * RF28 (fluxo 5): rede de segurança para webhook perdido. Enfileira a conciliação das
 * pendentes com cobrança e a recuperação das que ficaram sem referência. Só as do adaptador
 * atual (o gateway de outro adaptador não as conhece).
 */
@Injectable()
export class VarrerRecargasPendentesCasoDeUso {
  constructor(
    @Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio,
    @Inject(FILA_CONCILIACAO) private readonly fila: FilaConciliacaoPorta,
    @Inject(OPCOES_PAGAMENTOS) private readonly opcoes: OpcoesPagamentos,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(): Promise<{ conciliacoes: number; recuperacoes: number }> {
    const agora = this.relogio.agora().getTime();
    const janela = `varredura-${String(Math.floor(agora / 1000))}`;
    let conciliacoes = 0;
    let recuperacoes = 0;
    for (const recarga of await this.recargas.pendentesMaisAntigas(LIMITE_VARREDURA)) {
      if (recarga.adaptador !== this.opcoes.adaptador) continue;
      if (recarga.referenciaGateway !== null) {
        await this.fila.conciliar(recarga.referenciaGateway, janela);
        conciliacoes += 1;
      } else if (agora - recarga.paraProps().criadoEm.getTime() > SEM_REFERENCIA_APOS_MS) {
        await this.fila.recuperarCobranca(recarga.id, 0);
        recuperacoes += 1;
      }
    }
    return { conciliacoes, recuperacoes };
  }
}
