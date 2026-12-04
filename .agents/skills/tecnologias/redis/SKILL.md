---
name: redis
description: >-
  Padrões de uso do Redis (servidor 8.12, cliente ioredis 6) na API do WabazSMS:
  sessão no servidor, cache de preços dos provedores com TTL curto, limitação de
  requisições e conexão das filas. Use ao criar ou alterar código que lê ou grava no
  Redis, repositório de sessão, cache, contador de limite, configuração de conexão,
  REDIS_URL, chaves com TTL ou ajustes de maxmemory-policy e AOF. Palavras-gatilho:
  redis, ioredis, sessão, cache, TTL, rate limit, throttler, limite de requisições,
  noeviction. Não use para regras de filas e processadores (skill bullmq) nem para
  saldo ou dinheiro, que nunca ficam no Redis.
---

# Redis

## Visão geral

O Redis é memória rápida e descartável da API: sessão (ADR-004), cache de preço,
limites (RNF-06) e filas (ADR-005). Dinheiro e saldo nunca ficam nele: a fonte de
verdade é o PostgreSQL. Guia completo: `../wabazsms-docs/guias/tecnologias/redis.md`.

## Regras (faça)

- Use **ioredis 6** em toda a API, por um provedor único em
  `src/compartilhado/infraestrutura/redis/`. A aplicação depende de **portas**; só a
  `infraestrutura` importa `ioredis`.

  ```ts
  export const redisProvedor = {
    provide: REDIS,
    inject: [Configuracao],
    useFactory: (config: Configuracao) =>
      new Redis(config.redisUrl, { maxRetriesPerRequest: 1 }), // HTTP falha rápido
  };
  ```

- Dê **TTL a toda chave** de sessão, cache e limite (`'EX', segundos`). Com
  `noeviction`, chave sem prazo enche a memória e quem para primeiro são as filas.
- Prefixe as chaves por uso, em português: `sessao:`, `usuario:<id>:sessoes`,
  `cache:precos:`, `limite:`. O prefixo `bull:` é do BullMQ.
- Combine comandos dependentes com `multi()` ou Lua (`eval`): `INCR` e `EXPIRE`
  separados têm condição de corrida.

  ```ts
  await this.redis.multi()
    .set(`sessao:${hash}`, json, 'EX', ttl)
    .sadd(`usuario:${usuarioId}:sessoes`, hash)
    .expire(`usuario:${usuarioId}:sessoes`, ttl)
    .exec();
  ```

- Valide com **Zod** todo valor lido do Redis antes de usar (é entrada externa).
- Trate o cache como otimização: se o Redis falhar, o caso de uso consulta a fonte.
- Serialize `bigint` como string no JSON (o `JSON.stringify` não aceita `bigint`).
- Guarde o **hash** do token de sessão como chave, não o token.
- Para limites com mais de uma instância, implemente `ThrottlerStorage` do
  `@nestjs/throttler` com Redis num adaptador próprio (o pacote comunitário não declara
  NestJS 12).
- Configuração do servidor: `maxmemory-policy noeviction` (exigência do BullMQ) e
  `appendonly yes`. Confira com `CONFIG GET` após mudar.
- Feche a conexão em `onApplicationShutdown` com `await redis.quit()`.

## Anti-padrões (não faça)

- Guardar saldo, reserva, preço cobrado ou qualquer valor de carteira no Redis.

  ```ts
  // errado: saldo no Redis vira fonte de verdade paralela ao livro-caixa
  await redis.set(`saldo:${organizacaoId}`, saldo.toString());
  ```

- `KEYS *` ou varreduras em código de produção; use índices (SET) ou `SCAN`.
- `keyPrefix` do ioredis na conexão do BullMQ (proibido pela documentação do BullMQ).
- Reaproveitar o cliente HTTP (`maxRetriesPerRequest: 1`) como conexão de worker.
- Mudar a `maxmemory-policy` para `allkeys-lru` "para o cache se limpar": quebra filas.
- Logar `REDIS_URL` (contém senha) ou expor a porta do Redis no EasyPanel.
- Mexer no serviço Redis do EasyPanel sem pedido do Gabriel (AGENTS §4).

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/redis.md`
- PRD: `../wabazsms-docs/prd.md` (ADR-004, ADR-005, RNF-04, RNF-06)
- Skills relacionadas: `.agents/skills/tecnologias/bullmq/`,
  `.agents/skills/autenticacao-organizacoes/`, `.agents/skills/provedores-roteamento/`,
  `.agents/skills/tecnologias/docker/`
