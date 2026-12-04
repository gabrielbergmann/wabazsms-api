import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';

/** Encerra a sessão do cookie (RF21 da spec 002). */
@Injectable()
export class SairCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
  ) {}

  async executar(entrada: { tokenSessao: string }): Promise<void> {
    const sessao = await this.sessoes.buscarPorHash(this.geradorToken.hash(entrada.tokenSessao));
    if (sessao !== null) await this.sessoes.remover(sessao);
  }
}
