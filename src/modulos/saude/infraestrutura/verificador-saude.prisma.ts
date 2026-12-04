import { Injectable } from '@nestjs/common';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import type { VerificadorSaude } from '../aplicacao/verificador-saude.porta';

@Injectable()
export class VerificadorBanco implements VerificadorSaude {
  readonly nome = 'banco';

  constructor(private readonly prisma: PrismaServico) {}

  async verificar(): Promise<boolean> {
    const linhas = await this.prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
    return linhas[0]?.ok === 1;
  }
}
