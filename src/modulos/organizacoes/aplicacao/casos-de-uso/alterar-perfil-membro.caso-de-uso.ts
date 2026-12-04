import { Injectable } from '@nestjs/common';
import type { PerfilMembro } from '../../dominio/membro.entidade';
import { ExecutorAcaoMembro } from './acao-sobre-membro';
import type { AtorOrganizacao } from './ator-organizacao';
import { type MembroVisao, montarVisao } from './membro-visao';

/** Admin troca o perfil de um membro (RF10, RF14, RF15). */
@Injectable()
export class AlterarPerfilMembroCasoDeUso {
  constructor(private readonly acao: ExecutorAcaoMembro) {}

  async executar(entrada: {
    ator: AtorOrganizacao;
    membroId: string;
    perfil: PerfilMembro;
  }): Promise<MembroVisao> {
    const membro = await this.acao.executar(entrada.ator, entrada.membroId, {
      regraUltimoAdmin: { tipo: 'ALTERAR_PERFIL', novoPerfil: entrada.perfil },
      acaoAuditoria: 'membro.perfil_alterado',
      encerrarSessoes: false,
      aplicar: async (alvo, agora) => {
        const perfilAnterior = alvo.alterarPerfil(entrada.perfil, agora);
        await this.acao.membros.salvar(alvo);
        return { perfilAnterior, perfilNovo: entrada.perfil };
      },
    });
    return montarVisao(membro, this.acao.usuarios, entrada.ator.usuarioId);
  }
}
