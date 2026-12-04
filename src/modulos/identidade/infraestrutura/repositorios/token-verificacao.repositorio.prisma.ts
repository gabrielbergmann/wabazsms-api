import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  TipoTokenVerificacao,
  TokenVerificacao,
  TokenVerificacaoRepositorio,
} from '../../aplicacao/portas/token-verificacao.repositorio';

@Injectable()
export class TokenVerificacaoRepositorioPrisma implements TokenVerificacaoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(token: TokenVerificacao): Promise<void> {
    await this.transacao.cliente.tokenVerificacao.create({ data: token });
  }

  async buscarPorHashComBloqueio(
    hash: string,
    tipo: TipoTokenVerificacao,
  ): Promise<TokenVerificacao | null> {
    const cliente = this.transacao.cliente;
    await cliente.$queryRaw`SELECT id FROM tokens_verificacao WHERE hash = ${hash} FOR UPDATE`;
    return cliente.tokenVerificacao.findFirst({ where: { hash, tipo } });
  }

  async marcarUsado(id: string, agora: Date): Promise<void> {
    await this.transacao.cliente.tokenVerificacao.update({
      where: { id },
      data: { usadoEm: agora },
    });
  }

  async invalidarPendentes(
    usuarioId: string,
    tipo: TipoTokenVerificacao,
    agora: Date,
  ): Promise<void> {
    await this.transacao.cliente.tokenVerificacao.updateMany({
      where: { usuarioId, tipo, usadoEm: null },
      data: { usadoEm: agora },
    });
  }
}
