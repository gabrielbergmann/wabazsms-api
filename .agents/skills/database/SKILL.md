---
name: database
description: >-
  Persistência do wabazsms-api com Prisma e PostgreSQL: modelagem do schema (nomes,
  UUID v7, BigInt em centavos, timestamptz UTC), migrações, transações, bloqueio de
  linha com SELECT FOR UPDATE, índices, restrições únicas para idempotência, N+1,
  repositórios Prisma e retenção (apagar código e texto do SMS após 30 dias). Use ao
  criar ou alterar model, migração, repositório, consulta, índice, transação ou rotina
  de limpeza. Não use para regras do livro-caixa em si (skill carteira-financeiro) nem
  para detalhes da biblioteca (skill tecnologias/prisma).
---

# Database

## Visão geral

PostgreSQL com Prisma, restrito à camada de infraestrutura (ADR-003). O banco é a
última defesa da consistência do dinheiro: restrições únicas, transações e bloqueio de
linha garantem o que o código sozinho não garante sob concorrência.

## Regras (faça)

- **Model PascalCase singular, tabela snake_case plural, campos com `@map`.** Toda
  tabela de negócio tem `organizacao_id`.

  ```prisma
  model Lancamento {
    id             String         @id @db.Uuid
    carteiraId     String         @map("carteira_id") @db.Uuid
    organizacaoId  String         @map("organizacao_id") @db.Uuid
    tipo           TipoLancamento
    valorCentavos  BigInt         @map("valor_centavos")
    referenciaTipo String         @map("referencia_tipo")
    referenciaId   String         @map("referencia_id")
    criadoEm       DateTime       @default(now()) @map("criado_em") @db.Timestamptz(3)

    carteira Carteira @relation(fields: [carteiraId], references: [id])

    @@unique([tipo, referenciaTipo, referenciaId])
    @@index([carteiraId, criadoEm])
    @@map("lancamentos")
  }

  enum TipoLancamento {
    CREDITO
    RESERVA
    CAPTURA
    LIBERACAO
    ESTORNO
    AJUSTE
    @@map("tipo_lancamento")
  }
  ```

- **Ids são UUID v7** (ADR-015), coluna `@db.Uuid`, gerados pela aplicação pela porta
  `GeradorId` antes de persistir. Nunca use inteiro autoincremento nem UUID v4. A
  biblioteca geradora é definida na spec de fundação.
- **Dinheiro é `BigInt` em centavos** com sufixo `Centavos` (ADR-006). Converta para o
  tipo `Dinheiro` no repositório. Custo em dólar guarda a cotação usada junto.
  Nunca `Float` nem `Decimal` para dinheiro; cotação de câmbio não é dinheiro e nunca
  pode ser `Float` (use `Decimal`).
- **Datas são `DateTime @db.Timestamptz(3)` em UTC.** Conversão para
  `America/Sao_Paulo` só na apresentação.
- **Toda movimentação de dinheiro roda numa transação interativa que bloqueia a linha
  da carteira** antes de ler o saldo (ADR-003). Sem o bloqueio, dois pedidos
  simultâneos leem o mesmo saldo e gastam duas vezes.

  ```typescript
  await this.prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM carteiras WHERE id = ${carteiraId}::uuid FOR UPDATE`;
    const saldo = await this.calcularSaldo(tx, carteiraId);
    // valida e insere lançamentos com tx
  });
  ```

  O ADR-003 prevê o SQL tipado do Prisma para essas consultas; confira no guia do
  Prisma como ele está configurado no projeto antes de escrever. Use sempre o template
  com parâmetros (`$queryRaw` com crase) e nunca `$queryRawUnsafe` com texto concatenado.

- **Idempotência no banco por restrição única**, não por "consulta antes de inserir":
  - referência externa: `@@unique([provedor, referenciaExterna])` em recargas e
    tentativas; `@@unique([tipo, referenciaTipo, referenciaId])` em lançamentos;
  - `chaves_idempotencia` com `@@unique([organizacaoId, chave])`.

  Trate a violação de unicidade (`P2002`) como "já processado" e devolva o resultado
  existente.

- **Lançamentos são imutáveis.** O repositório só tem `inserir`; nenhum `update` nem
  `delete` em `lancamentos` ou `auditoria`. Uma proteção no próprio banco (gatilho que
  recusa `UPDATE`/`DELETE`) é recomendada; decida na spec.
- **Índices para cada consulta de listagem e filtro:** começam por `organizacao_id`
  (ex.: `@@index([organizacaoId, status, criadoEm])` em pedidos para RF-PED-12). Índice
  parcial para "pedidos em andamento" se a contagem do RF-PED-10 pesar.
- **Evite N+1:** carregue relações com `include`/`select` ou busque em lote com
  `where: { id: { in: ids } }`. Selecione só as colunas usadas.

  ```typescript
  const pedidos = await this.prisma.pedido.findMany({
    where: { organizacaoId, status: { in: statusFiltro } },
    select: { id: true, status: true, nivel: true, criadoEm: true, tentativas: { select: { status: true } } },
    orderBy: { criadoEm: 'desc' },
    take: limite,
  });
  ```

- **Paginação por cursor** (`id` UUID v7 é ordenável no tempo) em listagens grandes
  (extrato, pedidos, auditoria).
- **Retenção** (RF-PED-13, RNF-09): job diário que zera `codigo_recebido` e `texto_sms`
  de pedidos com `codigo_recebido_em` anterior a 30 dias, sem apagar o pedido. Em lotes,
  idempotente. Registros financeiros ficam 5 anos; registros de acesso, 6 meses. Ver
  skill `filas-tarefas`.

  ```typescript
  await this.prisma.pedido.updateMany({
    where: { codigoRecebidoEm: { lt: limite }, codigoRecebido: { not: null } },
    data: { codigoRecebido: null, textoSms: null },
  });
  ```

- **Migrações:** altere `prisma/schema.prisma` e gere a migração com
  `pnpm prisma migrate dev --name <descricao_em_portugues>` no banco **local**. Rodar
  migração é escrita em banco: o agente só roda quando a tarefa pedir; na dúvida,
  pergunte. Produção (`migrate deploy`) só com pedido explícito do Gabriel. Nunca edite
  uma migração já aplicada; crie outra.
- **Teste de repositório com PostgreSQL real** (Testcontainers) em
  `*.integracao.spec.ts`, incluindo concorrência (duas reservas simultâneas) e
  violação de unicidade.

## Anti-padrões (não faça)

- Ler saldo e gravar sem bloqueio nem transação.

  ```typescript
  // errado: corrida entre leitura e escrita
  const saldo = await this.prisma.lancamento.aggregate({ /* ... */ });
  if (saldo >= valor) await this.prisma.lancamento.create({ /* ... */ });
  ```

- `Number(valorCentavos)` ou `parseFloat` em dinheiro; `Float` no schema.
- Consulta sem `organizacaoId` em tabela de negócio.
- `findFirst` seguido de `create` como idempotência (perde para a concorrência).
- `prisma db push`, `migrate reset` ou SQL manual em banco que não seja de teste.
- Prisma fora de `infraestrutura/` ou tipo do Prisma devolvido pelo repositório.
- `DateTime` sem `@db.Timestamptz`.
- Apagar o pedido inteiro na retenção (o PRD manda manter os demais dados).

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — ADR-003, ADR-006, ADR-015, RF-CAR-01,
  RF-CAR-05, RF-PED-10, RF-PED-12, RF-PED-13, RNF-09, RNF-13.
- PRD técnico: `.spec/prd.md` — entidades principais.
- Constituição: `.agents/rules/AGENTS.md` (seções 4, 7, 8 e 9).
- Guias: `../wabazsms-docs/guias/tecnologias/prisma.md`,
  `../wabazsms-docs/guias/tecnologias/postgresql.md`,
  `../wabazsms-docs/guias/tecnologias/testcontainers.md`.
- Skills relacionadas: `carteira-financeiro`, `arquitetura`, `filas-tarefas`,
  `tecnologias/prisma`, `tecnologias/postgresql`, `tecnologias/testcontainers`.
