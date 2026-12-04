---
name: postgresql
description: >-
  Padrões de PostgreSQL na wabazsms-api: versão alvo 18, tipos uuid, bigint em centavos,
  timestamptz em UTC e jsonb, restrições únicas para idempotência, bloqueio de linha com
  SELECT FOR UPDATE, nível de isolamento Read Committed, deadlock e serialização,
  índices compostos por organizacao_id, índice em chave estrangeira, índice parcial,
  uuidv7, códigos de erro 23505, 40001 e 40P01 e conceito de backup no EasyPanel. Use ao
  modelar tabela, escrever SQL de migração ou TypedSQL, escolher índice, tratar
  concorrência ou idempotência, ou analisar consulta lenta. Não use para a API do Prisma
  Client (skill prisma) nem para configurar o EasyPanel.
---

# PostgreSQL

## Visão geral

PostgreSQL é o banco único da API, acessado só pelo Prisma na infraestrutura. Esta skill
garante que o banco seja a última barreira de consistência do dinheiro (RNF-13): tipos
exatos, restrições únicas contra duplicidade, bloqueio da carteira na ordem certa e
transações curtas. Versão alvo: **PostgreSQL 18** (18.7), porque o Prisma 7 suporta até o
18; o 19.0 (19/11/2026) fica para depois. A versão final é fixada na spec de fundação.

## Regras (faça)

- **Tipos certos:** `uuid` para ID, `bigint` em centavos para dinheiro, `timestamptz` para
  data e hora (sessão em UTC), `jsonb` para payload externo que precise ser guardado.

  ```sql
  CREATE TABLE lancamentos (
    id                 uuid        PRIMARY KEY,
    carteira_id        uuid        NOT NULL REFERENCES carteiras (id),
    tipo               tipo_lancamento NOT NULL,
    valor_centavos     bigint      NOT NULL CHECK (valor_centavos > 0),
    chave_idempotencia text        NOT NULL,
    criado_em          timestamptz NOT NULL,
    CONSTRAINT lancamentos_carteira_chave_uq UNIQUE (carteira_id, chave_idempotencia)
  );
  CREATE INDEX lancamentos_carteira_criado_idx ON lancamentos (carteira_id, criado_em);
  ```

  (Em produção o schema nasce do Prisma; o SQL à mão vai em migração `--create-only`.)

- **Idempotência por restrição única**, nunca por "consulta antes de inserir". Use
  `INSERT ... ON CONFLICT DO NOTHING RETURNING id` (sem linha = já processado) ou trate
  `23505` (no Prisma, `P2002`).

  ```sql
  INSERT INTO recargas_creditadas (id, pagamento_externo_id, organizacao_id, valor_centavos)
  VALUES ($1, $2, $3, $4)
  ON CONFLICT (pagamento_externo_id) DO NOTHING
  RETURNING id;
  ```

- **Bloqueie a carteira antes de ler o saldo**, dentro da transação, com `FOR UPDATE`.
  Read Committed reavalia o `WHERE` na versão nova da linha depois da espera, o que basta
  para movimentação serializada por carteira.

  ```sql
  SELECT id FROM carteiras WHERE organizacao_id = $1 FOR UPDATE;
  ```

- **Ordem fixa de bloqueio** em todos os fluxos (ex.: sempre carteira antes de pedido) e o
  modo mais forte logo no primeiro bloqueio: é a defesa contra deadlock (`40P01`).
- **Transação curta:** nada de rede (provedor, Mercado Pago, Meta) com bloqueio aberto.
- **Isolamento padrão Read Committed.** Se uma spec subir para Repeatable Read ou
  Serializable, repita a **transação inteira** em `40001` (no Prisma, `P2034`), com limite.
- **Índices pensados pela consulta:** composto começando por `organizacao_id`; índice em
  toda coluna de chave estrangeira (o PostgreSQL não cria sozinho); índice parcial para
  conjunto quente (pedidos em andamento).

  ```sql
  CREATE INDEX pedidos_em_andamento_idx ON pedidos (organizacao_id, criado_em)
    WHERE status IN ('aguardando_numero', 'aguardando_codigo');
  ```

  (Os valores de status são ilustrativos; os reais vêm da spec de pedidos.)

- **UUID v7:** a aplicação gera (ADR-015). No banco, `uuidv7()` (18+) serve para script e
  `uuid_extract_timestamp(id)` para conferência.
- **Analise consulta com `EXPLAIN`**; `EXPLAIN ANALYZE` executa a consulta, então só em
  `SELECT` e em ambiente seguro.
- **Somente leitura sem autorização:** o agente só executa `SELECT` em qualquer banco
  (local, teste ou produção). Qualquer outro comando, inclusive migração, pede autorização
  ao Gabriel antes, e só aquele comando.
- **Backup é do Gabriel:** o EasyPanel grava `pg_dump` (formato custom, `.sql.gz`) num
  storage provider configurado no servidor. O agente não configura nada no EasyPanel nem na
  AWS; pode sugerir teste de restauração e retenção alinhada ao RNF-09.

## Anti-padrões (não faça)

- `numeric`, `money` ou `float` para dinheiro; `timestamp` sem fuso.

  ```sql
  -- errado
  valor numeric(10,2), criado_em timestamp DEFAULT now()
  ```

- Checar duplicidade com `SELECT` e depois `INSERT`: duas requisições passam juntas.
- Ler saldo **antes** de bloquear a carteira, ou bloquear em ordens diferentes em fluxos
  diferentes.
- Segurar transação aberta esperando HTTP ou fila.
- Consulta de negócio sem `organizacao_id` no filtro.
- `CREATE INDEX CONCURRENTLY` dentro de migração transacional (falha); confirme como o
  Prisma aplica a migração antes de usar.
- Subir PostgreSQL 19 sem decisão registrada: o Prisma 7 não o lista como suportado.
- Rodar `UPDATE`, `DELETE`, `EXPLAIN ANALYZE` de escrita ou qualquer DDL sem autorização.

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/postgresql.md`
- Guias relacionados: `../wabazsms-docs/guias/tecnologias/prisma.md`, `../wabazsms-docs/guias/tecnologias/docker-easypanel.md`
- PRD do produto: `../wabazsms-docs/prd.md` (ADR-006, ADR-015; RF-CAR-05, RF-API-06; RNF-09, RNF-13)
- PRD técnico: `.spec/prd.md` (entidades principais)
- Skills relacionadas: `.agents/skills/database/`, `.agents/skills/carteira-financeiro/`, `.agents/skills/tecnologias/prisma/`, `.agents/skills/tecnologias/testcontainers/`
- Documentação oficial: <https://www.postgresql.org/docs/current/explicit-locking.html>, <https://www.postgresql.org/docs/current/transaction-iso.html>, <https://www.postgresql.org/docs/current/functions-uuid.html>, <https://www.postgresql.org/support/versioning/>
