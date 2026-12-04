import type { PrismaServico } from '../../src/compartilhado/infraestrutura/prisma/prisma.servico';

/**
 * Esvazia as tabelas do banco de teste. `TRUNCATE` não dispara os gatilhos por linha, então
 * também limpa as tabelas imutáveis. Os nomes vêm do catálogo do próprio banco.
 */
export async function limparBanco(prisma: PrismaServico): Promise<void> {
  const tabelas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tabelas.length === 0) return;
  const lista = tabelas.map((tabela) => `"public"."${tabela.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`);
}
