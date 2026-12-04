---
name: testcontainers
description: >-
  Padrões de testes de integração com Testcontainers 12 (PostgreSQL e Redis reais) na
  API do WabazSMS: globalSetup do Jest que sobe os containers e aplica as migrações
  Prisma com migrate deploy, isolamento entre testes, execução em série, testes de
  dinheiro com concorrência e idempotência, e fechamento de conexões. Use ao criar ou
  alterar arquivos .integracao.spec.ts, o ambiente de integração em test/integracao,
  ou ao rodar pnpm test:integration. Palavras-gatilho: testcontainers, integração,
  integracao.spec, PostgreSqlContainer, RedisContainer, banco de teste, migrate
  deploy. Não use para testes unitários com portas falsas (skill jest).
---

# Testcontainers

## Visão geral

Integração contra PostgreSQL e Redis reais em containers descartáveis, obrigatória
para regras de dinheiro (AGENTS §7). Guia:
`../wabazsms-docs/guias/tecnologias/testcontainers.md`.

## Regras (faça)

- Suba os containers **uma vez por execução**, no `globalSetup` do projeto
  `integracao` (`test/integracao/preparar-ambiente.ts`), e pare no `globalTeardown`.

  ```ts
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer(IMAGEM_POSTGRES).withDatabase('wabazsms_teste').start(),
    new RedisContainer(IMAGEM_REDIS).start(),
  ]);
  process.env.DATABASE_URL = postgres.getConnectionUri();
  process.env.REDIS_URL = redis.getConnectionUrl();
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], { stdio: 'inherit', env: process.env });
  ```

- Imagens numa constante única (`test/integracao/imagens.ts`), com a mesma major da
  produção no EasyPanel.
- Aplique o schema com `prisma migrate deploy` (as migrações versionadas, como em
  produção).
- Limpe o estado **antes de cada teste**: `TRUNCATE ... RESTART IDENTITY CASCADE` nas
  tabelas do schema `public` (menos `_prisma_migrations`) e `redis.flushdb()`.
- Rode em série: `jest --selectProjects integracao --runInBand` (todos os arquivos
  usam o mesmo banco).
- Feche tudo no `afterAll`: `prisma.$disconnect()`, `worker.close()`, `fila.close()`,
  `redis.quit()`. Handle aberto trava o Jest.
- Em dinheiro, teste o que só o banco real prova: duas operações simultâneas na mesma
  carteira (bloqueio de linha), repetição com a mesma chave de idempotência, rollback
  em falha no meio da transação.

  ```ts
  it('duas reservas simultâneas não deixam o saldo negativo', async () => {
    const resultados = await Promise.allSettled([reservar(carteiraId, 800n), reservar(carteiraId, 800n)]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
  ```

- Use sempre a URL devolvida pelo container (portas são aleatórias).

## Anti-padrões (não faça)

- Apontar `DATABASE_URL` de teste para banco local de desenvolvimento, HML ou
  produção: o teste escreve e apaga dados.

  ```ts
  // errado: banco real
  const prisma = criarPrismaDeTeste('postgresql://...@producao:5432/wabazsms');
  ```

- `prisma migrate dev` ou `db push` nos testes.
- Porta fixa (`localhost:5432`) no teste.
- Subir container por arquivo de teste (lento) ou rodar arquivos de integração em
  paralelo no mesmo banco.
- `snapshot()` com o banco `postgres`, ou `restoreSnapshot()` com conexões abertas.
- `TESTCONTAINERS_RYUK_DISABLED=true` (deixa containers órfãos).
- Chamar provedor, Mercado Pago, Meta ou IA reais: adaptadores falsos também aqui.

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/testcontainers.md`
- Constituição: `.agents/rules/AGENTS.md` (§6 e §7)
- PRD: `../wabazsms-docs/prd.md` (RNF-12, RNF-13, ADR-014)
- Skills relacionadas: `.agents/skills/tecnologias/jest/`, `.agents/skills/database/`,
  `.agents/skills/tecnologias/prisma/`, `.agents/skills/carteira-financeiro/`,
  `.agents/skills/tecnologias/bullmq/`
