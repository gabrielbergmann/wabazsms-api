# wabazsms-api

API do WabazSMS (NestJS 12, CommonJS, Node 26, pnpm 12, PostgreSQL 18, Redis 8, BullMQ 6,
Prisma 7). Base de rotas `/v1`. A fundação está descrita na spec
[`.spec/specs/001-fundacao.md`](.spec/specs/001-fundacao.md).

## Rodar local

Pré-requisitos: Node 26 (`>=26.1 <27`), pnpm 12 (`corepack` ou instalação própria) e Docker.

```bash
pnpm install
pnpm prisma:gerar         # gera o cliente Prisma em src/compartilhado/infraestrutura/prisma/gerado
docker compose up -d      # PostgreSQL, Redis, S3 (SeaweedFS) e Mailpit do projeto `wabazsms`
pnpm banco:migrar         # aplica as migrações (prisma migrate deploy)
pnpm seed:local           # bucket do S3, usuários, equipe e carteira de teste; só roda contra serviços locais
pnpm dev                  # API em http://localhost:3333
```

Não precisa de `.env`: fora de produção todas as variáveis têm padrão local que funciona com
o `compose.yaml`. Para mudar algo, copie `.env.example` para `.env` e edite (o `.env` não vai
para o Git). Em produção a API recusa subir com a chave mestra de exemplo, e-mail por SMTP
sem usuário e senha, log legível ou adaptador `simulado`, e informa só o **nome** das
variáveis com problema. SMTP autenticado é aceito em produção, sempre com TLS (STARTTLS na
porta 587); o SES pela API (`EMAIL_ADAPTADOR=ses`) continua disponível.

| Serviço | Endereço local |
|---|---|
| API | http://localhost:3333 (saúde em `/v1/saude`) |
| OpenAPI | http://localhost:3333/v1/openapi.json e interface em http://localhost:3333/v1/docs |
| PostgreSQL | `localhost:54329` (usuário, senha e banco `wabazsms`) |
| Redis | `localhost:63799` (AOF e `noeviction`) |
| S3 (SeaweedFS) | API S3 em http://localhost:9300; console em http://localhost:9301 |
| Mailpit | SMTP `localhost:1125`; caixa de entrada em http://localhost:8125 |

Credenciais locais (só deste ambiente, não são segredo): S3 `wabazsms-local` /
`wabazsms-local-segredo` (o console do SeaweedFS usa o usuário `admin` com a mesma senha).

#### Usuários de teste (`pnpm seed:local`)

Todos com a senha `Wabaz-Local-2026!`, e-mail já confirmado e cadastro completo. Só existem no
banco do compose; o seed recusa rodar em produção ou contra banco que não seja localhost.

| E-mail | Perfil | 2FA | Organizações |
|---|---|---|---|
| `superadmin@wabazsms.localhost` | Super Admin da plataforma | ativa | a própria |
| `suporte@wabazsms.localhost` | Suporte da plataforma | ativa | a própria |
| `admin@wabazsms.localhost` | usuário comum | ativa | a própria e Admin da "Organização Exemplo" |
| `operador@wabazsms.localhost` | usuário comum | não | a própria e Operador da "Organização Exemplo" |
| `financeiro@wabazsms.localhost` | usuário comum | não | a própria e Financeiro da "Organização Exemplo" |

O seed também deixa, na "Organização Exemplo", um convite `PENDENTE` de Operador para
`convidado@wabazsms.localhost` (sem conta) e três notificações no sino do Admin (uma já lida).
O token do convite não é guardado em texto: para testar a aceitação, entre como Admin, reenvie
o convite (`POST /v1/convites/{id}/reenviar`) e abra o link do e-mail no Mailpit.

Na carteira da "Organização Exemplo" o seed deixa um ajuste de R$ 200,00 ("Saldo de teste do
ambiente local"), uma recarga confirmada de R$ 50,00 pelo Pix simulado (saldo de R$ 250,00) e
os Termos da versão atual aceitos pelo Admin. O operador e o financeiro ainda precisam aceitar
os Termos para recarregar.

#### Recarga Pix no ambiente local (spec 004)

Fora de produção o padrão é `PAGAMENTOS_ADAPTADOR=simulado`: nada chama o Mercado Pago. Crie a
recarga (`POST /v1/recargas` com `{ "valorCentavos": 5000 }` e `Idempotency-Key`) e confirme
o pagamento com `POST /v1/recargas/{id}/simular-pagamento` (corpo opcional
`{ "valorPagoCentavos": 4000 }` para simular valor divergente, que vai para análise). A
conciliação roda na fila `pagamentos-conciliacao`, credita a carteira, publica
`carteira.atualizada` no SSE e manda notificação e e-mail (Mailpit).

Com `mercado-pago`, a API exige `MERCADO_PAGO_API_URL`, `MERCADO_PAGO_ACCESS_TOKEN`,
`MERCADO_PAGO_WEBHOOK_SEGREDO` e `MERCADO_PAGO_APLICACAO_ID`. A URL de notificação a cadastrar
no painel do Mercado Pago (Suas integrações > Webhooks, evento **Order**) é
`<API_URL>/v1/webhooks/mercado-pago` (`API_URL` com `https://`); a assinatura secreta gerada lá vai em
`MERCADO_PAGO_WEBHOOK_SEGREDO`.

Os segredos TOTP (base32) das contas com 2FA são fixos e estão em
`src/modulos/identidade/infraestrutura/usuarios-locais.semeador.ts`: cadastre-os num app
autenticador para gerar os códigos. Os códigos de recuperação não são gerados pelo seed. Em
ambiente local o Turnstile usa a chave de teste da Cloudflare: qualquer `tokenTurnstile` não
vazio passa (por exemplo, `XXXX.DUMMY.TOKEN.XXXX`).

Para parar sem perder dados: `docker compose stop`. `docker compose down -v` apaga os volumes
**deste** projeto.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm check` | gera o cliente Prisma, `format:check`, `lint` (com fronteiras de camadas), `typecheck` e testes unitários com cobertura. Obrigatório antes de concluir qualquer tarefa |
| `pnpm test:integration` | testes `*.integracao.spec.ts` com PostgreSQL e Redis descartáveis (Testcontainers; precisa do Docker) |
| `pnpm test:cobertura` | unitários e integração juntos, com cobertura |
| `pnpm openapi:exportar` | compila e grava `openapi.json` na raiz sem conectar em banco ou Redis (o app lê `../wabazsms-api/openapi.json`) |
| `pnpm prisma:migrar --name <nome>` | cria e aplica migração no banco **local** do compose (`prisma migrate dev`) |
| `pnpm banco:migrar` | aplica as migrações versionadas (`prisma migrate deploy`); é o comando de deploy |
| `pnpm build` / `pnpm start` | compila para `dist/` e sobe a API compilada |
| `pnpm admin:definir-perfil -- --email <e-mail> --perfil SUPER_ADMIN\|SUPORTE\|NENHUM` | define o perfil de plataforma de um usuário já cadastrado, registra auditoria e encerra as sessões dele; sai com código 1 se o e-mail não existir. Roda o código compilado (`dist/`): localmente, `pnpm build` antes; no container, `docker exec <container> pnpm admin:definir-perfil -- ...` |

## Estrutura

```text
src/
  main.ts, configurar-aplicacao.ts, app.modulo.ts
  compartilhado/      dominio (Dinheiro, ErroDominio, EventoDominio), aplicacao (portas e
                      idempotência), infraestrutura (config, logs, prisma, redis, filas,
                      criptografia, e-mail, S3, tempo real, limites), apresentacao (Problem
                      Details, pipe Zod, guarda de Origin, interceptors, OpenAPI)
  modulos/<modulo>/   dominio, aplicacao, infraestrutura, apresentacao, <modulo>.modulo.ts
  scripts/            exportar-openapi.ts, seed-local.ts, semeadores.ts
prisma/schema/        um arquivo .prisma por módulo (base.prisma tem generator e datasource)
prisma/migrations/    migrações versionadas
test/                 apoio aos testes (Testcontainers, falsos)
```

O ESLint barra importação na direção errada entre camadas (`eslint-plugin-boundaries`):
domínio só usa domínio; aplicação usa domínio e aplicação; infraestrutura e apresentação
usam tudo do próprio módulo e do compartilhado. Um módulo usa outro **só** pela aplicação
(casos de uso exportados), a partir da própria infraestrutura.

## Como estender (convenções para as próximas specs)

### Novo módulo

1. Crie `src/modulos/<modulo>/` com as pastas das camadas e `<modulo>.modulo.ts`.
2. Registre o módulo em `src/app.modulo.ts` (lista `imports`).
3. Portas transversais já estão disponíveis em todo lugar (módulo global): injete pelo token,
   por exemplo `@Inject(GERADOR_ID)`, `@Inject(RELOGIO)`, `@Inject(GERENCIADOR_TRANSACAO)`,
   `@Inject(PUBLICADOR_EVENTOS)`, `@Inject(PUBLICADOR_TEMPO_REAL)`, `@Inject(ENVIADOR_EMAIL)`,
   `@Inject(ARMAZENAMENTO_OBJETOS)`, `@Inject(CIFRADOR)`, `@Inject(REGISTRADOR_AUDITORIA)`
   (tokens em `src/compartilhado/aplicacao/*.porta.ts`).
4. Repositório Prisma usa `TransacaoPrisma.cliente` (participa da transação corrente). Caso
   de uso abre transação com `gerenciador.emTransacao(async () => { ... })`.

### Schema Prisma e migração

1. Crie `prisma/schema/<modulo>.prisma` (models em PascalCase singular com `@@map` para a
   tabela snake_case no plural; colunas com `@map`).
2. `pnpm prisma:migrar --name <assunto>` gera a migração e o cliente. SQL que o Prisma não
   expressa (gatilho, CHECK, índice parcial) vai na própria migração, criada com
   `pnpm exec prisma migrate dev --create-only --name <assunto>`, editada e aplicada com
   `pnpm prisma:migrar`. Tabela só de inserção reaproveita a função `recusar_alteracao()`:
   `CREATE TRIGGER <tabela>_imutavel BEFORE UPDATE OR DELETE ON <tabela> FOR EACH ROW EXECUTE FUNCTION recusar_alteracao();`

### Rotas HTTP

- Controlador fino: valide com Zod em `@Body({ schema })`, `@Query({ schema })` ou
  `@Param({ schema })` (o pipe global gera o erro 400 com `erros`). O esquema também entra
  no OpenAPI; nomeie com `.meta({ id: 'Nome' })` e documente respostas com
  `@ApiResponse({ status, standardSchema })`.
- Erro de negócio: lance `ErroDominio` (código estável com prefixo do módulo, `tipo` define o
  status). Nunca lance `HttpException`.
- Rota que movimenta dinheiro: `@Idempotente()` (exige `Idempotency-Key` e a organização no
  contexto). Limite: `@LimitarRequisicoes('autenticacao' | 'financeiro' | 'apiPublica')`.
- Guards de autenticação chamam `IdentidadeRequisicao.definir(req, { usuarioId,
  organizacaoId, chaveApiId })`; o controlador lê com `@Contexto()`.
- Depois de criar ou mudar rota, rode `pnpm openapi:exportar` e versione o `openapi.json`.

### Filas (BullMQ)

- No módulo: `BullModule.registerQueue({ name: '<fila>' })`, processador em
  `infraestrutura/filas/<tarefa>.processador.ts` (`@Processor('<fila>')`, classe que estende
  `WorkerHost`). A conexão e os padrões de retentativa já vêm do `FilasModulo`.
- Tarefa periódica: `fila.upsertJobScheduler(...)` no `onApplicationBootstrap` (exemplo:
  `src/compartilhado/infraestrutura/idempotencia/manutencao.processador.ts`). `jobId` sem `:`.

### Eventos

- Evento de domínio: classe que estende `EventoDominio` com `static readonly NOME =
  '<modulo>.<fato>'`; publique com `PUBLICADOR_EVENTOS.publicar(evento)` (entrega depois do
  commit) e ouça com `@OnEvent(MeuEvento.NOME)` num adaptador da infraestrutura do módulo
  interessado.
- Tempo real (SSE): `PUBLICADOR_TEMPO_REAL.publicar(organizacaoId, { tipo, dados: { id } })`
  com `tipo` do contrato (`pedido.atualizado`, `carteira.atualizada`, `notificacao.criada`).
  O app recebe em `GET /v1/eventos`; evento com `dados.usuarioId` só vai para esse usuário.
- Notificação no app: injete `CriarNotificacaoCasoDeUso` (exportado por `NotificacoesModulo`)
  com `destinatarios` `{ usuarioIds }`, `{ permissao }` ou `{ perfilPlataforma }`; participa da
  transação de quem chama, ignora duplicata pela chave `<tipo>:<referencia.tipo>:<referencia.id>`
  e nunca leva código, PIN ou token no título ou na mensagem.

### Rotas protegidas por permissão

- Declare `@ExigePermissao('<area>:<acao>')` (catálogo em
  `src/modulos/organizacoes/dominio/catalogo-permissoes.ts`), nunca perfil. A `PermissaoGuarda`
  confere organização ativa, membro, organização bloqueada e 2FA exigida; misturar permissão
  de organização e de plataforma na mesma rota quebra a subida da aplicação.

### Seed local

1. Crie `src/modulos/<modulo>/infraestrutura/<assunto>.semeador.ts` implementando `Semeador`
   (`src/compartilhado/infraestrutura/semeadores/semeador.ts`): idempotente, pega o que
   precisa com `app.get(...)`.
2. Registre a instância em `src/scripts/semeadores.ts`, na ordem das dependências.
3. Credenciais de teste ficam só no semeador e neste README.

### Testes

- Unitário: `<arquivo>.spec.ts` ao lado do código. Integração: `<arquivo>.integracao.spec.ts`
  (usa `test/integracao/criar-aplicacao.ts`, `limpar-banco.ts` e `http.ts`).
- Integrações externas nunca são chamadas nos testes: `criarAplicacao(controladores,
  substituicoes)` troca providers por falsos de `test/falsos/` (Siteverify do Turnstile,
  provedor OIDC do Google, `EnviadorEmail`) e `test/integracao/capturar-logs.ts` captura o log
  para conferir que nada sensível vaza. Os casos de uso de identidade têm um kit com portas
  falsas em `test/falsos/identidade.ts`.
- Adaptadores que só fazem sentido contra infraestrutura real terminam em `.prisma.ts` ou
  `.redis.ts` (ou `.semeador.ts`): ficam fora da cobertura do `pnpm test` e são cobertos
  pelo `pnpm test:integration`.
- Cobertura mínima de 80%; 100% em `src/compartilhado/dominio/dinheiro*`, em documento,
  senha, TOTP e base32 da identidade, e no domínio e na aplicação de `carteira` e
  `pagamentos` (dinheiro, spec 004). Os casos de uso de dinheiro têm falsos em
  `test/falsos/carteira.ts`, `test/falsos/pagamentos.ts` e `test/falsos/pagamentos-kit.ts`;
  o Mercado Pago é testado só com `test/falsos/servidor-http-falso.ts`.

## Docker

`Dockerfile` multiestágio (Node 26 Alpine, pnpm copiado da imagem oficial, usuário `node`,
`tini`). O container sobe com `node dist/main.js`; as migrações rodam com
`pnpm banco:migrar` no mesmo container antes de liberar a versão.
