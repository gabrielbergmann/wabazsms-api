import { Injectable } from '@nestjs/common';
import { ExecutorAcaoMembro } from './acao-sobre-membro';
import type { AtorOrganizacao } from './ator-organizacao';

/**
 * Admin remove um membro: apaga o vínculo, derruba as sessões e guarda o perfil na auditoria
 * (RF13, RF14, ADR-004 e ADR-005). O mesmo e-mail pode ser convidado de novo.
 */
@Injectable()
export class RemoverMembroCasoDeUso {
  constructor(private readonly acao: ExecutorAcaoMembro) {}

  async executar(entrada: { ator: AtorOrganizacao; membroId: string }): Promise<void> {
    await this.acao.executar(entrada.ator, entrada.membroId, {
      regraUltimoAdmin: { tipo: 'REMOVER' },
      acaoAuditoria: 'membro.removido',
      encerrarSessoes: true,
      aplicar: async (alvo) => {
        await this.acao.membros.remover(alvo);
        return { perfil: alvo.perfil };
      },
    });
  }
}
