import { Injectable } from '@nestjs/common';
import { ExecutorAcaoMembro } from './acao-sobre-membro';
import type { AtorOrganizacao } from './ator-organizacao';
import { type MembroVisao, montarVisao } from './membro-visao';

/** Admin desativa um membro e derruba as sessões dele (RF11, RF14, ADR-004). */
@Injectable()
export class DesativarMembroCasoDeUso {
  constructor(private readonly acao: ExecutorAcaoMembro) {}

  async executar(entrada: { ator: AtorOrganizacao; membroId: string }): Promise<MembroVisao> {
    const membro = await this.acao.executar(entrada.ator, entrada.membroId, {
      regraUltimoAdmin: { tipo: 'DESATIVAR' },
      acaoAuditoria: 'membro.desativado',
      encerrarSessoes: true,
      aplicar: async (alvo, agora) => {
        alvo.desativar(agora);
        await this.acao.membros.salvar(alvo);
        return { perfil: alvo.perfil };
      },
    });
    return montarVisao(membro, this.acao.usuarios, entrada.ator.usuarioId);
  }
}
