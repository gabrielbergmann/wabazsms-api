import type { PrismaServico } from '../../src/compartilhado/infraestrutura/prisma/prisma.servico';

/** Código do PostgreSQL para deadlock: o `TRUNCATE` concorre com as rotinas da aplicação. */
const DEADLOCK = '40P01';
const TENTATIVAS = 5;

/**
 * Esvazia as tabelas do banco de teste. `TRUNCATE` não dispara os gatilhos por linha, então
 * também limpa as tabelas imutáveis. Os nomes vêm do catálogo do próprio banco. As rotinas em
 * segundo plano da aplicação (varreduras, filas) podem segurar bloqueios de linha enquanto o
 * `TRUNCATE` pede o bloqueio exclusivo de todas as tabelas; num deadlock, tenta de novo.
 */
export async function limparBanco(prisma: PrismaServico): Promise<void> {
  const tabelas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tabelas.length === 0) return;
  const lista = tabelas.map((tabela) => `"public"."${tabela.tablename}"`).join(', ');
  for (let tentativa = 1; ; tentativa += 1) {
    try {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`);
      return;
    } catch (erro) {
      if (tentativa >= TENTATIVAS || !ehDeadlock(erro)) throw erro;
      await new Promise((resolver) => setTimeout(resolver, 50 * tentativa));
    }
  }
}

function ehDeadlock(erro: unknown): boolean {
  return erro instanceof Error && erro.message.includes(DEADLOCK);
}
