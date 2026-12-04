import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';

/**
 * Grava a organização ativa na sessão. Exportado para a troca de organização da spec 003, que
 * confere antes se o usuário é membro ativo dela.
 */
@Injectable()
export class DefinirOrganizacaoAtivaDaSessaoCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {}

  async executar(entrada: {
    usuarioId: string;
    sessaoId: string;
    organizacaoId: string;
  }): Promise<void> {
    const sessoes = await this.sessoes.listarDoUsuario(entrada.usuarioId);
    const sessao = sessoes.find((candidata) => candidata.id === entrada.sessaoId);
    if (sessao === undefined) throw IdentidadeErros.naoAutenticado();
    sessao.definirOrganizacaoAtiva(entrada.organizacaoId);
    const agora = this.relogio.agora();
    await this.sessoes.salvar(sessao, sessao.segundosRestantes(agora, this.opcoes.sessao));
  }
}
