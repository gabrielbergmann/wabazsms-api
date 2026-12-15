import { Inject, Injectable } from '@nestjs/common';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import type { Sessao } from '../../dominio/sessao.entidade';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';

/** Encerra uma sessão do próprio usuário pelo id público e a devolve (RF21 da spec 002). */
@Injectable()
export class EncerrarSessaoCasoDeUso {
  constructor(@Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio) {}

  async executar(entrada: { usuarioId: string; sessaoId: string }): Promise<Sessao> {
    const sessoes = await this.sessoes.listarDoUsuario(entrada.usuarioId);
    const alvo = sessoes.find((sessao) => sessao.id === entrada.sessaoId);
    // Sessão de outro usuário responde igual a inexistente (não confirma que o id existe).
    if (alvo === undefined) throw IdentidadeErros.sessaoNaoEncontrada();
    await this.sessoes.remover(alvo);
    return alvo;
  }
}
