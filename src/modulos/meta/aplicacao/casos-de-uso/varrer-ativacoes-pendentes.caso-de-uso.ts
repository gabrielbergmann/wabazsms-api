import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
} from '../portas/ativacao-waba.repositorio';

export const ATIVACAO_PARADA_MS = 2 * 60_000;
export const LOTE_VARREDURA_ATIVACOES = 200;

/**
 * Rede de segurança (spec 007, Sequência passo 4): reenfileira ativações `EM_ANDAMENTO` sem
 * mudança há mais de 2 min. O `AvancarAtivacaoWaba` aplica o prazo máximo (RF24) mesmo com a
 * BM parada e só chama a Meta com a BM conectada.
 */
@Injectable()
export class VarrerAtivacoesPendentesCasoDeUso {
  constructor(
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(): Promise<{ reenfileiradas: number }> {
    const antesDe = new Date(this.relogio.agora().getTime() - ATIVACAO_PARADA_MS);
    const ids = await this.ativacoes.listarParadas(antesDe, LOTE_VARREDURA_ATIVACOES);
    for (const id of ids) await this.agendador.avancarAtivacao(id, 'varredura');
    return { reenfileiradas: ids.length };
  }
}
