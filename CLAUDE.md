# CLAUDE.md — wabazsms-api

> API do WabazSMS (NestJS). Lido no início de toda sessão do Claude Code.

## Constituição

Siga **integralmente** as regras em [.agents/rules/AGENTS.md](.agents/rules/AGENTS.md).

## Contexto de produto

- PRD técnico deste repositório: [.spec/prd.md](.spec/prd.md)
- PRD do produto (fonte de verdade): `../wabazsms-docs/prd.md`
- Specs de feature: `.spec/specs/`
- Guias de referência: `../wabazsms-docs/guias/` (provedores, Mercado Pago, Meta,
  Google, SES, MinIO, Turnstile e cada tecnologia da stack)

## Skills do projeto

Vivem em `.agents/skills/` (expostas via `.claude/skills/`) e carregam pela descrição.

| Skill | Quando carregar |
|---|---|
| `arquitetura` | Módulos, camadas, casos de uso, portas e adaptadores |
| `convencoes` | Nomes em português, pastas, arquivos, commits |
| `seguranca` | Autenticação, autorização, validação, segredos, LGPD |
| `database` | Schema Prisma, migrações, transações, índices |
| `carteira-financeiro` | Saldo, reserva, cobrança, estorno, livro-caixa, Dinheiro |
| `provedores-roteamento` | Adaptadores dos provedores, níveis Bronze/Silver/Gold |
| `meta-whatsapp` | Embedded Signup, WABA, registro de número |
| `pagamentos-mercadopago` | Recarga Pix, webhook, conciliação |
| `autenticacao-organizacoes` | Sessão, Google, 2FA, organizações, perfis |
| `api-publica-webhooks` | Chaves de API, escopos, webhooks de saída, idempotência |
| `landing-verificacao` | Landings temporárias em `*.lp.cronn.dev` |
| `filas-tarefas` | BullMQ: consulta a provedor, expiração, reenvios |
| `logs-erros` | Problem Details, mensagens amigáveis, Pino, mascaramento |
| `tecnologias/*` | NestJS, Prisma, PostgreSQL, Redis, BullMQ, Jest, Testcontainers, Pino, Docker |

## Comandos

> Os scripts são criados pela spec de fundação. Até lá, os comandos não existem.

```bash
pnpm install              # instalar dependências
pnpm check                # format + lint + typecheck + testes unitários (obrigatório antes de concluir)
pnpm test:integration     # testes com PostgreSQL e Redis reais (Testcontainers)
docker compose up -d      # PostgreSQL, Redis e MinIO locais
```

## Convenções não óbvias

- Código em português, sem acento (`criarPedido`, `CarteiraRepositorio`, tabela `pedidos`).
- Dinheiro sempre em centavos `bigint` com o tipo `Dinheiro`.
- Nunca chamar provedor, Mercado Pago de produção ou Meta com credencial real sem
  pedido explícito: gasta dinheiro.
- Sem CI e sem gancho de pré-commit: `pnpm check` é a única barreira.
