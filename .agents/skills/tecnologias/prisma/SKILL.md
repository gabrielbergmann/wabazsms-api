---
name: prisma
description: >-
  Padrões do Prisma ORM 7 na wabazsms-api: gerador prisma-client com output e
  moduleFormat cjs, driver adapter @prisma/adapter-pg, prisma.config.ts, models em
  português com @@map e @map em snake_case, UUID v7 gerado na aplicação, dinheiro em
  BigInt, datas Timestamptz, índices e restrições únicas de idempotência, repositórios
  só na infraestrutura, transações interativas, SELECT FOR UPDATE com TypedSQL e
  migrações. Use ao criar ou alterar schema.prisma, migração, repositório Prisma,
  transação, consulta SQL tipada ou PrismaServico. Não use para regra de negócio da
  carteira (skill carteira-financeiro) nem para conceitos do banco em si (skill postgresql).
---

# Prisma

## Visão geral

O Prisma 7.10.1 é o acesso ao PostgreSQL da API, confinado à infraestrutura (ADR-003). A
documentação principal do site já descreve o Prisma 8 (release candidate, API diferente);
esta skill mantém o código no Prisma 7 e evita os erros que mais custam: versão errada,
tipo do Prisma vazando para o domínio, dinheiro em `Decimal`, data sem fuso, consulta sem
organização, transação longa e migração rodada sem autorização.

## Regras (faça)

- **Fixe a versão 7.10.1** em `prisma`, `@prisma/client` e `@prisma/adapter-pg`. A tag
  `latest` do pacote `prisma` aponta para o 8.0.0-rc. Consulte a documentação em
  `https://www.prisma.io/docs/orm/v7/...`, não a página principal.

- **Gerador e cliente do Prisma 7:** `prisma-client` com `output` obrigatório,
  `moduleFormat = "cjs"` (o projeto é CommonJS) e `typedSql` em preview. Importe do
  caminho gerado. Depois de mudar o schema, rode `pnpm prisma generate` (o `migrate dev`
  não gera mais).

  ```prisma
  generator client {
    provider        = "prisma-client"
    output          = "../src/compartilhado/prisma/gerado"
    moduleFormat    = "cjs"
    previewFeatures = ["typedSql"]
  }
  datasource db {
    provider = "postgresql"
  }
  ```

- **Cliente com driver adapter e URL validada:** `PrismaServico` estende `PrismaClient`,
  recebe a URL do `ConfigService` e desconecta em `onModuleDestroy`.

  ```ts
  @Injectable()
  export class PrismaServico extends PrismaClient implements OnModuleDestroy {
    constructor(config: ConfigService<Ambiente, true>) {
      super({ adapter: new PrismaPg({ connectionString: config.get('DATABASE_URL', { infer: true }) }) });
    }
    async onModuleDestroy(): Promise<void> {
      await this.$disconnect();
    }
  }
  ```

- **Model em português, banco em snake_case:** model PascalCase singular, `@@map` no
  plural, `@map` em cada coluna composta, índices e restrições nomeados com `map:`.

  ```prisma
  model Lancamento {
    id               String         @id @db.Uuid
    carteiraId       String         @map("carteira_id") @db.Uuid
    tipo             TipoLancamento
    valorCentavos    BigInt         @map("valor_centavos")
    chaveIdempotencia String        @map("chave_idempotencia")
    criadoEm         DateTime       @map("criado_em") @db.Timestamptz(3)

    carteira Carteira @relation(fields: [carteiraId], references: [id])

    @@unique([carteiraId, chaveIdempotencia], map: "lancamentos_carteira_chave_uq")
    @@index([carteiraId, criadoEm], map: "lancamentos_carteira_criado_idx")
    @@map("lancamentos")
  }
  ```

- **ID sem `@default`:** o UUID v7 é gerado na aplicação antes de persistir (ADR-015), por
  uma porta de geração de ID implementada com `crypto.randomUUIDv7()` (Node 26.1+).
- **Dinheiro `BigInt` (centavos)** e **datas `@db.Timestamptz(3)`** sempre.
- **Idempotência no banco:** restrição única para chave de idempotência, ID de pagamento
  externo e ID externo de tentativa; trate a violação (`P2002`) como "já processado".
- **Toda consulta de negócio filtra por `organizacaoId`** (use `findFirst({ where: { id, organizacaoId } })`).
- **Repositório converte para o domínio:** recebe/devolve entidades; tipos gerados não saem
  de `infraestrutura`.

  ```ts
  async buscarPorId(organizacaoId: string, id: string): Promise<Pedido | null> {
    const linha = await this.prisma.pedido.findFirst({ where: { id, organizacaoId } });
    return linha === null ? null : PedidoMapeador.paraDominio(linha);
  }
  ```

- **Transação interativa curta**, sem chamada externa dentro. Padrões da v7: `maxWait`
  2000 ms, `timeout` 5000 ms, isolamento do banco (Read Committed). Com `Serializable`,
  repita a transação inteira quando vier `P2034`, com limite de tentativas.

- **Bloqueio de linha com TypedSQL** dentro da transação. Arquivo em `prisma/sql/` com nome
  de identificador JS; gere com `pnpm prisma generate --sql`.

  ```sql
  -- prisma/sql/bloquearCarteira.sql
  -- @param {String} $1:organizacaoId
  SELECT id FROM carteiras WHERE organizacao_id = $1::uuid FOR UPDATE
  ```

  ```ts
  await this.prisma.$transaction(async (tx) => {
    const [carteira] = await tx.$queryRawTyped(bloquearCarteira(organizacaoId));
    if (carteira === undefined) throw new CarteiraNaoEncontradaErro(organizacaoId);
    // ler saldo e gravar lançamento sob o bloqueio
  });
  ```

- **Migrações:** local com `pnpm prisma migrate dev --name <acao-em-kebab>` (ou
  `--create-only` para editar o SQL: índice parcial, `CHECK`); produção com
  `pnpm prisma migrate deploy` **só por pedido explícito do Gabriel**. Antes de qualquer
  comando que escreva em banco (inclusive local e de teste: `migrate dev`, `reset`,
  `db execute`, seed), **peça autorização** e rode só aquele comando.

- **Feche o ciclo:** rode `pnpm prisma validate`, `pnpm check` e, como toca persistência,
  `pnpm test:integration`; relate o resultado.

## Anti-padrões (não faça)

- `pnpm add -D prisma` sem versão, ou copiar `db.transaction`/`tx.orm...` da documentação do
  Prisma 8.
- Importar `PrismaClient` ou tipos gerados em `dominio`/`aplicacao` (o lint barra).
- `Decimal`/`Float` para dinheiro; `DateTime` sem `@db.Timestamptz`.

  ```prisma
  // errado
  valor    Decimal
  criadoEm DateTime @default(now())
  ```

- `findUnique({ where: { id } })` em dado de negócio sem `organizacaoId`: vaza dado entre
  organizações.
- Checar duplicidade com `findFirst` antes do `create`: corrida; use restrição única.
- Chamar provedor, Mercado Pago ou Meta dentro de `$transaction`: segura conexão e
  bloqueio e estoura o `timeout`.
- `$queryRawUnsafe`, `$executeRawUnsafe` ou `Prisma.raw` com dado externo: injeção de SQL.

  ```ts
  // errado
  await this.prisma.$queryRawUnsafe(`SELECT * FROM pedidos WHERE id = '${id}'`);
  ```

- Editar migração já aplicada em produção; rodar `migrate reset`/`migrate dev` contra banco
  que não seja o local; rodar migração sem autorização.
- Devolver `bigint` direto na resposta HTTP.

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/prisma.md`
- Guias relacionados: `../wabazsms-docs/guias/tecnologias/postgresql.md`, `../wabazsms-docs/guias/tecnologias/nestjs.md`
- PRD do produto: `../wabazsms-docs/prd.md` (ADR-003, ADR-006, ADR-015; RF-CAR-05; RNF-13)
- PRD técnico: `.spec/prd.md` (entidades principais)
- Skills relacionadas: `.agents/skills/database/`, `.agents/skills/carteira-financeiro/`, `.agents/skills/arquitetura/`, `.agents/skills/tecnologias/postgresql/`, `.agents/skills/tecnologias/testcontainers/`
- Documentação oficial (v7): <https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions>, <https://www.prisma.io/docs/orm/v7/prisma-client/using-raw-sql/typedsql>, <https://www.prisma.io/docs/orm/v7/reference/prisma-cli-reference>
