import { Injectable } from '@nestjs/common';
import { ExecutorAcaoMembro } from './acao-sobre-membro';
import type { AtorOrganizacao } from './ator-organizacao';
import { type MembroVisao, montarVisao } from './membro-visao';

/** Admin reativa um membro desativado (RF12). */
@Injectable()
export class ReativarMembroCasoDeUso {
  constructor(private readonly acao: ExecutorAcaoMembro) {}

  async executar(entrada: { ator: AtorOrganizacao; membroId: string }): Promise<MembroVisao> {
    const membro = await this.acao.executar(entrada.ator, entrada.membroId, {
      regraUltimoAdmin: null,
      acaoAuditoria: 'membro.reativado',
      encerrarSessoes: false,
      aplicar: async (alvo, agora) => {
        alvo.reativar(agora);
        await this.acao.membros.salvar(alvo);
        return { perfil: alvo.perfil };
      },
    });
    return montarVisao(membro, this.acao.usuarios, entrada.ator.usuarioId);
  }
}
