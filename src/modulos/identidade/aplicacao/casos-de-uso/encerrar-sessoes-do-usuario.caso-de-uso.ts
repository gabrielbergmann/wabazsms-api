import { Inject, Injectable } from '@nestjs/common';
import {
  DESAFIO_SEGUNDO_FATOR_REPOSITORIO,
  type DesafioSegundoFatorRepositorio,
} from '../portas/desafio-segundo-fator.repositorio';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';

/**
 * Derruba na hora todas as sessões e desafios de 2FA de um usuário (RF22 da spec 002;
 * RF-AUT-12). Exportado para os módulos que desativam, removem ou bloqueiam usuários.
 */
@Injectable()
export class EncerrarSessoesDoUsuarioCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(DESAFIO_SEGUNDO_FATOR_REPOSITORIO)
    private readonly desafios: DesafioSegundoFatorRepositorio,
  ) {}

  async executar(entrada: { usuarioId: string }): Promise<{ sessoesEncerradas: number }> {
    const sessoesEncerradas = await this.sessoes.removerTodasDoUsuario(entrada.usuarioId);
    await this.desafios.removerTodosDoUsuario(entrada.usuarioId);
    return { sessoesEncerradas };
  }
}
