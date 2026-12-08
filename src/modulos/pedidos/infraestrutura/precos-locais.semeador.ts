import type { INestApplicationContext } from '@nestjs/common';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import type { Semeador } from '../../../compartilhado/infraestrutura/semeadores/semeador';
import type { NivelPedido } from '../dominio/nivel';

/** Preços de exemplo do ambiente local (DP-01). Em produção nenhum preço é criado. */
export const PRECOS_LOCAIS_CENTAVOS: Readonly<Record<NivelPedido, bigint>> = {
  BRONZE: 900n,
  SILVER: 1_300n,
  GOLD: 1_900n,
};

/**
 * Preço de cada nível (seed da spec 006). Idempotente: só cria a linha que falta, sem
 * sobrescrever um preço já ajustado à mão no ambiente local.
 */
export class PrecosLocaisSemeador implements Semeador {
  readonly nome = 'precos dos niveis (spec 006)';

  async executar(app: INestApplicationContext): Promise<void> {
    const prisma = app.get(PrismaServico);
    const agora = new Date();
    for (const [nivel, precoCentavos] of Object.entries(PRECOS_LOCAIS_CENTAVOS) as [
      NivelPedido,
      bigint,
    ][]) {
      await prisma.precoNivel.upsert({
        where: { nivel },
        create: { nivel, precoCentavos, atualizadoEm: agora },
        update: {},
      });
    }
  }
}
