import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { TipoSessao } from '../../dominio/sessao.entidade';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';

export interface SessaoResumo {
  id: string;
  tipo: TipoSessao;
  criadaEm: Date;
  ultimoUsoEm: Date;
  expiraEm: Date;
  ip: string;
  agenteUsuario: string;
  atual: boolean;
}

/** Sessões vigentes do usuário, a mais recente primeiro (RF20 da spec 002). */
@Injectable()
export class ListarSessoesCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {}

  async executar(entrada: { usuarioId: string; sessaoIdAtual: string }): Promise<SessaoResumo[]> {
    const agora = this.relogio.agora();
    const sessoes = await this.sessoes.listarDoUsuario(entrada.usuarioId);
    return sessoes
      .filter((sessao) => sessao.estaVigente(agora, this.opcoes.sessao))
      .sort((a, b) => b.criadaEm.getTime() - a.criadaEm.getTime())
      .map((sessao) => ({
        id: sessao.id,
        tipo: sessao.tipo,
        criadaEm: sessao.criadaEm,
        ultimoUsoEm: sessao.ultimoUsoEm,
        expiraEm: sessao.expiraEm,
        ip: sessao.ip,
        agenteUsuario: sessao.agenteUsuario,
        atual: sessao.id === entrada.sessaoIdAtual,
      }));
  }
}
