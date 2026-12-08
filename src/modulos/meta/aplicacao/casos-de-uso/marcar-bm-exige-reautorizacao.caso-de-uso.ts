import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { NOTIFICADOR_META, type NotificadorMetaPorta } from '../portas/notificador-meta.porta';

/**
 * Token ou permissão da BM perdidos (RF11): marca `EXIGE_REAUTORIZACAO`, avisa os Admins da
 * organização uma vez por ciclo de conexão e registra no log. Repetir não avisa de novo.
 */
@Injectable()
export class MarcarBmExigeReautorizacaoCasoDeUso {
  constructor(
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(NOTIFICADOR_META) private readonly notificador: NotificadorMetaPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MarcarBmExigeReautorizacaoCasoDeUso.name);
  }

  async executar(entrada: { bmId: string; motivo: string }): Promise<boolean> {
    const bm = await this.bms.buscarPorId(entrada.bmId);
    if (bm === null) return false;
    const agora = this.relogio.agora();
    const marcada = await this.transacao.emTransacao(async () => {
      const mudou = await this.bms.marcarExigeReautorizacao(bm.id, entrada.motivo, agora);
      if (!mudou) return false;
      const ciclo = (bm.reautorizadaEm ?? bm.conectadaEm).toISOString();
      await this.notificador.reautorizacaoNecessaria({
        organizacaoId: bm.organizacaoId,
        bmId: bm.id,
        nomeBm: bm.nome ?? bm.metaBmId,
        chave: `meta.reautorizacao_necessaria:bm:${bm.id}:${ciclo}`,
      });
      return true;
    });
    if (marcada) {
      this.logger.warn(
        { bmId: bm.id, organizacaoId: bm.organizacaoId, motivo: entrada.motivo },
        'bm da meta exige reautorizacao',
      );
    }
    return marcada;
  }
}
