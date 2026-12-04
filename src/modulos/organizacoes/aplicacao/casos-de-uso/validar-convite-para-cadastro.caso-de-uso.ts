import { Injectable } from '@nestjs/common';
import { AceitacaoConvite } from './aceitacao-convite';

/**
 * Antes de criar a conta no cadastro com convite (RF23): o token precisa valer e o e-mail ser o
 * do convite. Erro aqui impede o cadastro inteiro.
 */
@Injectable()
export class ValidarConviteParaCadastroCasoDeUso {
  constructor(private readonly aceitacao: AceitacaoConvite) {}

  async executar(entrada: { token: string; email: string }): Promise<{ organizacaoId: string }> {
    const convite = await this.aceitacao.conviteValido(entrada.token, entrada.email, false);
    return { organizacaoId: convite.organizacaoId };
  }
}
