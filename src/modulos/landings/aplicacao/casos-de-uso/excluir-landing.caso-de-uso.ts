import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { landingDaOrganizacao } from './landing-visao';
import { ObjetosLanding } from './objetos-landing';

export interface EntradaExcluirLanding {
  organizacaoId: string;
  landingId: string;
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF23 (ADR-007): o cliente exclui `RASCUNHO` ou vencida na hora, como no RF22; publicada no
 * ar responde `LANDING_NAO_PODE_EXCLUIR`. Excluir de novo uma apagada não muda nada.
 */
@Injectable()
export class ExcluirLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly objetos: ObjetosLanding,
  ) {}

  executar(entrada: EntradaExcluirLanding): Promise<void> {
    return this.transacao.emTransacao(async () => {
      const landing = landingDaOrganizacao(
        await this.landings.bloquearPorId(entrada.landingId),
        entrada.organizacaoId,
      );
      if (landing.status === 'APAGADA') return;
      const agora = this.relogio.agora();
      const statusAnterior = landing.statusEfetivo(agora);
      landing.exigirExcluivel(agora);
      await this.objetos.apagar(landing, agora);
      await this.auditoria.registrar({
        acao: 'landing.excluida',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: landing.organizacaoId,
        recursoTipo: 'landing',
        recursoId: landing.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { statusAnterior },
      });
    });
  }
}
