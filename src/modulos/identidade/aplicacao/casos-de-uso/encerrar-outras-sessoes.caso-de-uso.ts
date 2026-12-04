import { Inject, Injectable } from '@nestjs/common';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';

/** Encerra todas as sessões do usuário menos a atual (RF21 da spec 002). */
@Injectable()
export class EncerrarOutrasSessoesCasoDeUso {
  constructor(@Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio) {}

  async executar(entrada: { usuarioId: string; sessaoIdAtual: string }): Promise<number> {
    const outras = (await this.sessoes.listarDoUsuario(entrada.usuarioId)).filter(
      (sessao) => sessao.id !== entrada.sessaoIdAtual,
    );
    await Promise.all(outras.map((sessao) => this.sessoes.remover(sessao)));
    return outras.length;
  }
}
