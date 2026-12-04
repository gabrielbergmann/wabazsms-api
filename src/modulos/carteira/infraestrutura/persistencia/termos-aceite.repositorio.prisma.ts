import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { TermosAceiteRepositorio } from '../../aplicacao/portas/termos-aceite.repositorio';
import type { AceiteTermos } from '../../dominio/termos';

/** Aceites dos Termos (RF17): único por usuário e versão. */
@Injectable()
export class TermosAceiteRepositorioPrisma implements TermosAceiteRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  /** `ON CONFLICT DO NOTHING` (via `skipDuplicates`): o repetido não aborta a transação. */
  async registrar(aceite: AceiteTermos): Promise<boolean> {
    const { count } = await this.transacao.cliente.termosAceite.createMany({
      data: [aceite],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async aceitou(usuarioId: string, versao: string): Promise<boolean> {
    const linha = await this.transacao.cliente.termosAceite.findUnique({
      where: { usuarioId_versao: { usuarioId, versao } },
      select: { id: true },
    });
    return linha !== null;
  }
}
