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
import { LandingErros } from '../../dominio/landing.erros';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { type LandingVisao, MontadorLandings } from './landing-visao';

export interface EntradaRetirarLanding {
  landingId: string;
  motivo: string;
  /** Super Admin ou Suporte da plataforma (rota na 010). */
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF24 (ADR-007, rota na 010): a plataforma tira a landing do ar por abuso, sem reembolso; a
 * renderização para na hora e a renovação passa a ser recusada. Repetir não muda nada.
 */
@Injectable()
export class RetirarLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(entrada: EntradaRetirarLanding): Promise<LandingVisao> {
    const landing = await this.transacao.emTransacao(async () => {
      const atual = await this.landings.bloquearPorId(entrada.landingId);
      if (atual === null) throw LandingErros.naoEncontrada();
      const statusAnterior = atual.statusEfetivo(this.relogio.agora());
      if (!atual.retirar(entrada.motivo, entrada.usuarioId, this.relogio.agora())) return atual;
      await this.landings.salvar(atual);
      await this.auditoria.registrar({
        acao: 'landing.retirada',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: atual.organizacaoId,
        recursoTipo: 'landing',
        recursoId: atual.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { statusAnterior, motivo: atual.paraProps().retiradaMotivo },
      });
      return atual;
    });
    return this.montador.visao(landing);
  }
}
