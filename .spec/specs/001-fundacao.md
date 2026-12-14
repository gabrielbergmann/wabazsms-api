# Spec 001 — Fundação da API (projeto, infraestrutura compartilhada e ambiente local)

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD técnico (`.spec/prd.md`) e do PRD do produto
> (`../wabazsms-docs/prd.md`, incluindo as Decisões provisórias DP-01 a DP-24).
> Escrita sem rodadas de perguntas, por ordem do Gabriel (02/12/2026, 23h58): as dúvidas
> foram decididas pela recomendação técnica mais simples e segura e registradas como ADR.

| Campo | Valor |
|-------|-------|
| ID | 001 |
| Slug | `fundacao` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-03 |
| Responsável | Agente de implementação (pedido do Gabriel, 02/12/2026) |

## Objetivo

Entregar a base executável da `wabazsms-api`: projeto NestJS configurado, barreira de
qualidade (`pnpm check`), testes unitários e de integração, ambiente local completo
(PostgreSQL, Redis, S3 local e Mailpit) e a infraestrutura transversal que todos os
módulos de negócio usam (configuração, logs, erros, dinheiro, identificadores,
criptografia, banco, filas, idempotência, limites, segurança HTTP, eventos, e-mail,
armazenamento, auditoria, saúde e OpenAPI). As specs 002 a 010 só acrescentam módulos.

## Contexto

O repositório tem apenas a estrutura SDD (constituição, skills, PRD técnico). Nenhum
código existe. O PRD do produto fixa a stack (DP-18) e várias regras transversais
(RNF-04 a RNF-13, ADR-002 a ADR-017) que precisam existir antes de qualquer módulo de
negócio; sem elas, cada spec reinventaria erro, log, transação e idempotência de forma
diferente. O contrato entre API e app (rotas `/v1`, Problem Details, `Idempotency-Key`,
SSE, cookie `wabazsms_sessao`, dinheiro em centavos) também nasce aqui.

## Escopo

**Dentro do escopo**
- Projeto NestJS 12 em CommonJS, pnpm 12, Node 26, TypeScript 6.0 estrito, ESLint flat
  com typescript-eslint estrito com tipos e fronteiras de camadas, Prettier, Jest com
  `@swc/jest` (projetos `unitario` e `integracao`), Testcontainers (PostgreSQL 18 e
  Redis 8), cobertura (80% geral; 100% em `src/compartilhado/dominio/dinheiro*`).
- Scripts `dev`, `build`, `start`, `format`, `format:check`, `lint`, `typecheck`, `test`,
  `test:integration`, `test:cobertura`, `check`, `openapi:exportar`, `seed:local`,
  `prisma:gerar`, `prisma:validar`, `prisma:migrar` (desenvolvimento), `banco:migrar`
  (`migrate deploy`).
- `src/compartilhado/`: configuração validada com Zod; logger Pino com contexto e
  redação; `ErroDominio` e filtro global de Problem Details; tipo `Dinheiro`; porta de
  geração de UUID v7; porta de relógio; cifrador AES-256-GCM; serviço Prisma e
  gerenciador de transação; Redis; BullMQ (conexão compartilhada, padrões de
  retentativa); idempotência por `Idempotency-Key`; limitação de requisições; segurança
  HTTP (helmet, CORS, guarda de `Origin`); hub de eventos em tempo real (Redis pub/sub);
  barramento de eventos de domínio em processo; porta de e-mail (SMTP e SES v2); porta de
  armazenamento de objetos (S3); contexto da requisição.
- Módulo `auditoria` (tabela imutável `auditoria` e porta `RegistradorAuditoria`).
- Módulo `saude` com `GET /v1/saude` (banco e Redis).
- OpenAPI em `/v1/openapi.json` e documentação em `/v1/docs`; `pnpm openapi:exportar`
  grava `openapi.json` na raiz sem precisar de banco nem Redis.
- `compose.yaml` (projeto `wabazsms`), `Dockerfile` multistage básico, `.dockerignore`,
  `.env.example`, `README.md` com como rodar e as convenções de extensão.
- Estrutura do `pnpm seed:local` (registro de semeadores) e o primeiro semeador (bucket
  do S3 local).
- Migração inicial do Prisma com `chaves_idempotencia` e `auditoria`.

**Fora do escopo**
- Sessão, login, cookie de sessão em si, 2FA, Turnstile (spec de identidade).
- Organizações, organização ativa e a rota `GET /v1/eventos` (spec de organizações): esta
  spec entrega só o hub de eventos e o contexto da requisição prontos para uso.
- Qualquer regra de negócio (carteira, pedidos, provedores, pagamentos, Meta, landings,
  API pública, administração, notificações).
- Provedor de números simulado e Pix simulado (cada spec dona cria o seu adaptador
  simulado; esta spec define a regra de recusa em produção e o padrão).
- Templates de e-mail e fila de e-mails (spec de notificações).
- Deploy, EasyPanel, CI, gancho de pré-commit, qualquer recurso na AWS.
- Validação e regravação de imagens (spec de landings).

## Histórias de usuário

- **HU01** — Como desenvolvedor (humano ou agente) do WabazSMS, quero subir o ambiente
  local com um comando e ver a API respondendo, para começar a implementar módulos sem
  configurar infraestrutura à mão.
- **HU02** — Como desenvolvedor, quero uma barreira de qualidade única (`pnpm check`) e
  testes de integração com banco e Redis reais, para não quebrar regra de dinheiro nem
  fronteira de camada.
- **HU03** — Como cliente do app ou integrador, quero receber erros em formato único, em
  português, com código estável e código de rastreio, para saber o que corrigir e para o
  suporte achar o problema.
- **HU04** — Como cliente, quero que repetir uma chamada que movimenta dinheiro com a
  mesma `Idempotency-Key` não cobre duas vezes, para poder tentar de novo com segurança.
- **HU05** — Como Gabriel (operador), quero que a API recuse subir em produção com
  configuração insegura, para não ir ao ar com adaptador simulado ou sem chave mestra.
- **HU06** — Como responsável pela segurança, quero logs estruturados sem dado sensível,
  trilha de auditoria imutável, cabeçalhos de segurança, CORS restrito, proteção contra
  CSRF e limite de requisições, para cumprir ASVS 2, LGPD e Marco Civil.
- **HU07** — Como desenvolvedor do app, quero o OpenAPI versionado na raiz da API e
  servido em `/v1/openapi.json`, para gerar o cliente com Orval.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Desenvolvedor / agente | Sobe o ambiente, roda `pnpm check`, acrescenta módulos |
| App (`wabazsms-app`) | Consome erros, OpenAPI, CORS, cabeçalhos |
| Integrador (API pública) | Usa `Idempotency-Key`, recebe Problem Details |
| Gabriel (operador) | Configura variáveis de produção; roda migração em produção |
| Módulos de negócio (specs 002 a 010) | Usam as portas e serviços compartilhados |

## Requisitos Funcionais (EARS)

### Projeto e qualidade
- **RF01** (HU02) — O projeto DEVE oferecer o script `pnpm check`, que executa em
  sequência `format:check`, `lint`, `typecheck` e `test` (unitários com cobertura) e
  falha no primeiro erro. _(ubíquo)_
- **RF02** (HU02) — O projeto DEVE oferecer `pnpm test:integration`, que sobe PostgreSQL
  18 e Redis 8 descartáveis (Testcontainers), aplica as migrações versionadas e executa
  os testes `*.integracao.spec.ts` em série. _(ubíquo)_
- **RF03** (HU02) — SE a cobertura dos testes unitários ficar abaixo de 80% no geral ou
  abaixo de 100% em `src/compartilhado/dominio/dinheiro*`, ENTÃO `pnpm test` DEVE
  falhar. _(indesejado)_
- **RF04** (HU02) — SE um arquivo de `dominio` importar framework, ORM, Zod, BullMQ ou
  Redis, ou uma camada importar outra na direção proibida, ENTÃO `pnpm lint` DEVE
  falhar. _(indesejado)_

### Configuração
- **RF05** (HU01) — O sistema DEVE validar todas as variáveis de ambiente com Zod na
  inicialização e, fora de produção, aplicar padrões que funcionam com o `compose.yaml`
  local. _(ubíquo)_
- **RF06** (HU05) — SE `NODE_ENV=production` e faltar uma variável obrigatória, a chave
  mestra for a chave local de exemplo, o e-mail usar o adaptador `smtp` sem usuário e
  senha (ADR-001.26), o log legível estiver ligado ou algum adaptador estiver em modo simulado, ENTÃO o sistema DEVE
  recusar a subida informando apenas o **nome** das variáveis com problema.
  _(indesejado)_

### Erros
- **RF07** (HU03) — QUANDO ocorrer qualquer erro numa requisição, o sistema DEVE
  responder em Problem Details (RFC 9457) com `Content-Type: application/problem+json` e
  corpo `{ type, title, status, detail, instance, codigo, rastreio }`. _(evento)_
- **RF08** (HU03) — QUANDO a entrada falhar na validação, o sistema DEVE responder HTTP
  400 com `codigo` `VALIDACAO_ENTRADA_INVALIDA` e `erros: [{ campo, mensagem }]`, sem
  ecoar o valor enviado. _(evento)_
- **RF09** (HU03) — SE o erro não for conhecido, ENTÃO o sistema DEVE responder 500 com
  mensagem genérica amigável e registrar o detalhe técnico só no log. _(indesejado)_
- **RF10** (HU03) — O `rastreio` DEVE ser igual ao identificador da requisição, devolvido
  também no cabeçalho `X-Request-Id` e presente em todas as linhas de log da requisição.
  _(ubíquo)_

### Logs
- **RF11** (HU06) — O sistema DEVE registrar logs JSON com `requestId` e, quando
  conhecidos, `usuarioId` e `organizacaoId`. _(ubíquo)_
- **RF12** (HU06) — O sistema DEVE mascarar nos logs senha, token, chave, segredo,
  `authorization`, cookie, CPF, CNPJ, código recebido, PIN e a query string das URLs
  (onde provedores levam `api_key`). _(ubíquo)_

### Dinheiro, identificadores, tempo e criptografia
- **RF13** (HU04) — O sistema DEVE representar dinheiro pelo tipo `Dinheiro` (centavos
  inteiros `bigint`, moeda explícita), recusar operação entre moedas diferentes e
  converter para número JSON inteiro só quando o valor for um inteiro seguro. _(ubíquo)_
- **RF14** (HU02) — O sistema DEVE gerar identificadores UUID v7 por uma porta de geração
  de ids e obter a hora atual por uma porta de relógio. _(ubíquo)_
- **RF15** (HU06) — O sistema DEVE cifrar segredos de terceiros com AES-256-GCM, IV
  aleatório por cifragem e versão da chave junto do dado; SE o dado cifrado for alterado
  ou a chave não conferir, ENTÃO a decifragem DEVE falhar. _(ubíquo/indesejado)_

### Banco e transações
- **RF16** (HU02) — O sistema DEVE oferecer um gerenciador de transação em que chamadas
  aninhadas participam da transação externa e ações registradas para "depois do commit"
  só rodam se a transação confirmar. _(ubíquo)_

### Idempotência
- **RF17** (HU04) — ONDE uma rota estiver marcada como idempotente, o sistema DEVE exigir
  o cabeçalho `Idempotency-Key` com um UUID; sem ele, responder 400
  (`IDEMPOTENCIA_CHAVE_AUSENTE` ou `IDEMPOTENCIA_CHAVE_INVALIDA`). _(opcional)_
- **RF18** (HU04) — QUANDO uma requisição repetir a mesma chave, na mesma organização,
  com o mesmo método, rota e corpo, dentro de 24 h de uma execução concluída, o sistema
  DEVE devolver a resposta guardada (mesmo status e corpo) sem executar de novo, com o
  cabeçalho `Idempotent-Replayed: true`. _(evento)_
- **RF19** (HU04) — SE a mesma chave chegar com corpo, método ou rota diferentes, ENTÃO o
  sistema DEVE responder 409 `IDEMPOTENCIA_CORPO_DIFERENTE`; SE a primeira execução ainda
  estiver em andamento, ENTÃO DEVE responder 409 `IDEMPOTENCIA_EM_PROCESSAMENTO`.
  _(indesejado)_
- **RF20** (HU04) — SE a execução falhar, ENTÃO o sistema DEVE liberar a chave para que
  uma nova tentativa com a mesma chave execute de novo. _(indesejado)_

### Limites de requisição
- **RF21** (HU06) — ONDE uma rota declarar uma política de limite, o sistema DEVE contar
  as requisições no Redis por janela de 60 s e, SE o limite for ultrapassado, responder
  429 `LIMITE_REQUISICOES_EXCEDIDO` com `Retry-After`. Políticas (DP-22): `autenticacao`
  10/min por IP; `financeiro` 30/min por organização; `apiPublica` 120/min por chave.
  _(opcional/indesejado)_

### Segurança HTTP
- **RF22** (HU06) — O sistema DEVE enviar cabeçalhos de segurança (CSP, HSTS,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `X-Frame-Options`/`frame-ancestors`) e permitir CORS com credenciais somente para a
  origem `APP_URL`. _(ubíquo)_
- **RF23** (HU06) — SE uma requisição com método que altera estado (POST, PUT, PATCH,
  DELETE) trouxer o cookie `wabazsms_sessao` e o `Origin` (ou, na falta dele, a origem do
  `Referer`) for diferente de `APP_URL` ou estiver ausente, ENTÃO o sistema DEVE responder
  403 `SEGURANCA_ORIGEM_NAO_PERMITIDA`. _(indesejado)_

### Eventos
- **RF24** (HU01) — O sistema DEVE oferecer publicação de eventos de domínio em processo
  que, dentro de transação, só entrega os eventos depois do commit. _(ubíquo)_
- **RF25** (HU01) — QUANDO um evento de tempo real for publicado para uma organização, o
  sistema DEVE entregá-lo a todos os assinantes daquela organização em qualquer instância
  da API (Redis pub/sub), e a nenhum assinante de outra organização. _(evento)_

### E-mail e armazenamento
- **RF26** (HU01) — O sistema DEVE enviar e-mail por uma porta única, com adaptador
  escolhido por `EMAIL_ADAPTADOR` (`smtp` para o Mailpit local ou, em produção, um SMTP
  autenticado com TLS, ADR-001.26; `ses` para o Amazon SES v2). _(ubíquo)_
- **RF27** (HU01) — O sistema DEVE gravar, ler e remover objetos por uma porta de
  armazenamento S3 compatível, configurada só por variáveis de ambiente. _(ubíquo)_

### Auditoria
- **RF28** (HU06) — O sistema DEVE oferecer aos módulos o registro de auditoria (quem,
  o quê, quando, IP, recurso e dados não sensíveis) numa tabela que recusa `UPDATE` e
  `DELETE` no próprio banco. _(ubíquo)_

### Saúde e documentação
- **RF29** (HU01) — QUANDO receber `GET /v1/saude`, o sistema DEVE verificar banco e
  Redis e responder 200 `{ status: 'ok', ... }` ou 503 `{ status: 'indisponivel', ... }`.
  _(evento)_
- **RF30** (HU07) — O sistema DEVE servir em `GET /v1/openapi.json` e na interface
  `/v1/docs` só o recorte público do OpenAPI (rotas `/v1/publica`, os componentes que elas
  usam e o esquema `chaveApi`), e `pnpm openapi:exportar` DEVE gravar o documento completo
  em `openapi.json` na raiz, sem conectar em banco ou Redis. (ADR-001.25) _(ubíquo)_

### Ambiente local
- **RF31** (HU01) — `docker compose up -d` DEVE subir PostgreSQL 18 (54329), Redis 8
  (63799, AOF e `noeviction`), S3 local (9300, console 9301) e Mailpit (SMTP 1125,
  web 8125) com volumes nomeados no projeto `wabazsms`. _(ubíquo)_
- **RF32** (HU01) — `pnpm seed:local` DEVE executar os semeadores registrados, em ordem,
  e SE `NODE_ENV=production` ou o banco não for local, ENTÃO DEVE recusar. _(ubíquo/indesejado)_

## Requisitos Não-Funcionais

- **RNF01** — `pnpm check` termina sem erros; cobertura ≥ 80% (linhas, funções, ramos e
  comandos) e 100% em `src/compartilhado/dominio/dinheiro*`.
- **RNF02** — `GET /v1/saude` responde em menos de 300 ms com banco e Redis locais
  saudáveis (RNF-01 do produto).
- **RNF03** — Sem `any`, `as unknown as`, `@ts-ignore`, `console.log`, catch vazio
  (constituição, seção 3); `strict`, `noUncheckedIndexedAccess` e
  `exactOptionalPropertyTypes` ligados.
- **RNF04** — Versões fixadas (sem `^`, `~` ou `latest`) conforme DP-18 e guias.
- **RNF05** — Encerramento gracioso: `SIGTERM` fecha HTTP, workers, Redis e Prisma.
- **RNF06** — Nenhum segredo real no repositório; `.env.example` só com valores locais
  não secretos.

## Design técnico

### Camadas e pastas

```text
src/
  main.ts                         bootstrap (prefixo /v1, cookie-parser, helmet, CORS, pipe, shutdown)
  app.modulo.ts                   módulo raiz (registra infraestrutura e módulos de negócio)
  compartilhado/
    dominio/                      Dinheiro, ErroDominio, EventoDominio, campos sensíveis
    aplicacao/                    portas transversais (GeradorId, Relogio, Cifrador,
                                  GerenciadorTransacao, PublicadorEventos, PublicadorTempoReal,
                                  AssinanteTempoReal, EnviadorEmail, ArmazenamentoObjetos,
                                  RegistradorAuditoria, LimitadorRequisicoes) e o serviço de
                                  idempotência (porta de repositório própria)
    infraestrutura/               config, logs, prisma, transacao, redis, filas, criptografia,
                                  identificadores, relogio, eventos, tempo-real, email,
                                  armazenamento, idempotencia, limites
    apresentacao/                 filtro de Problem Details, pipe de validação, contexto da
                                  requisição, guarda de Origin, interceptors de idempotência e
                                  de limite, decorators, OpenAPI
    compartilhado.modulo.ts       módulo global com os provedores transversais
  modulos/
    auditoria/                    dominio, aplicacao, infraestrutura, auditoria.modulo.ts
    saude/                        aplicacao, infraestrutura, apresentacao, saude.modulo.ts
  scripts/
    exportar-openapi.ts           grava openapi.json (app em modo preview, sem conexões)
    seed-local.ts                 executa os semeadores registrados
prisma/
  schema/                         um arquivo .prisma por módulo (base.prisma tem generator e datasource)
  migrations/
  sql/                            TypedSQL (quando houver)
test/integracao/                  globalSetup/teardown do Testcontainers e utilitários
```

### Fluxo de uma requisição

1. `pino-http` gera o `requestId` (aceita `X-Request-Id` só se for UUID; senão UUID v7) e
   devolve `X-Request-Id`.
2. helmet e CORS; `cookie-parser`.
3. Guarda global de `Origin` (RF23); guards de sessão/chave das specs 002 e de API
   pública preenchem `req.contexto` (usuário, organização, chave) e o log.
4. Interceptor global de limite (RF21) e interceptor global de idempotência (RF17 a
   RF20); ambos só agem em rotas com o decorator correspondente.
5. Pipe global `StandardSchemaValidationPipe` valida parâmetros com `schema` (Zod); falha
   vira `ErroValidacao`.
6. Controlador chama um caso de uso; erro sobe para o filtro global (RF07 a RF10).

### Contratos (API / dados)

**Problem Details** (todas as rotas):

```json
{
  "type": "about:blank",
  "title": "Requisição inválida",
  "status": 400,
  "detail": "Alguns campos estão inválidos. Corrija os campos indicados e tente de novo.",
  "instance": "/v1/pedidos",
  "codigo": "VALIDACAO_ENTRADA_INVALIDA",
  "rastreio": "0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61",
  "erros": [{ "campo": "nivel", "mensagem": "Opção inválida: esperado um de \"bronze\"|\"silver\"|\"gold\"" }]
}
```

Mapa `tipo` do `ErroDominio` → HTTP: `VALIDACAO` 400, `NAO_AUTENTICADO` 401,
`PROIBIDO` 403, `NAO_ENCONTRADO` 404, `CONFLITO` 409, `REGRA_NEGOCIO` 422,
`LIMITE_EXCEDIDO` 429, `INTEGRACAO` 502, `INDISPONIVEL` 503. `title` é a frase do status
em português. `instance` é o caminho sem query string.

Códigos de erro criados nesta spec (contrato público, estáveis):

| Código | HTTP | Quando |
|---|---|---|
| `VALIDACAO_ENTRADA_INVALIDA` | 400 | Falha do esquema Zod |
| `REQUISICAO_MALFORMADA` | 400 | JSON inválido no corpo |
| `IDEMPOTENCIA_CHAVE_AUSENTE` | 400 | Rota idempotente sem `Idempotency-Key` |
| `IDEMPOTENCIA_CHAVE_INVALIDA` | 400 | `Idempotency-Key` que não é UUID |
| `SEGURANCA_ORIGEM_NAO_PERMITIDA` | 403 | RF23 |
| `RECURSO_NAO_ENCONTRADO` | 404 | Rota inexistente |
| `IDEMPOTENCIA_CORPO_DIFERENTE` | 409 | RF19 |
| `IDEMPOTENCIA_EM_PROCESSAMENTO` | 409 | RF19 |
| `REQUISICAO_MUITO_GRANDE` | 413 | Corpo acima do limite do parser |
| `REQUISICAO_RECUSADA` | 4xx | Outra exceção HTTP do framework (status preservado) |
| `IDEMPOTENCIA_SEM_ORGANIZACAO` | 401 | Rota idempotente sem organização no contexto |
| `LIMITE_REQUISICOES_EXCEDIDO` | 429 | RF21 |
| `ERRO_INTERNO` | 500 | RF09 |
| `EMAIL_FALHA_ENVIO` | 502 | Falha do SMTP ou do SES |
| `ARMAZENAMENTO_FALHA` | 502 | Falha do S3 |
| `CRIPTOGRAFIA_FALHA_DECIFRAR` | 503 | Dado cifrado alterado, versão ou chave errada |

**Saúde** — `GET /v1/saude` (público):

```json
{ "status": "ok", "verificacoes": { "banco": "ok", "redis": "ok" } }
```

503 com `"status": "indisponivel"` e a verificação com `"falha"`.

**OpenAPI** — `GET /v1/openapi.json`, UI em `GET /v1/docs`; arquivo `openapi.json`
versionado na raiz (lido pelo Orval do app em `../wabazsms-api/openapi.json`).

**Cabeçalhos expostos ao app (CORS):** `X-Request-Id`, `Retry-After`,
`Idempotent-Replayed`. Aceitos: `Content-Type`, `Idempotency-Key`, `X-Request-Id`,
`Authorization`.

**Tabela `chaves_idempotencia`**

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid PK | UUID v7 |
| `organizacao_id` | uuid | escopo da chave (organização da sessão ou da chave de API) |
| `chave` | uuid | valor do cabeçalho |
| `metodo`, `rota` | text | método e caminho da requisição, sem query |
| `hash_requisicao` | text | SHA-256 de método + rota + corpo canônico |
| `estado` | enum `estado_chave_idempotencia` (`EM_PROCESSAMENTO`, `CONCLUIDA`) | |
| `status_resposta` | int null | status HTTP guardado |
| `corpo_resposta` | jsonb null | corpo guardado |
| `criado_em`, `travada_ate`, `expira_em` | timestamptz(3) | trava de execução e validade de 24 h |

Únicos/índices: `(organizacao_id, chave)` único; índice em `expira_em`.

**Tabela `auditoria`** (imutável; gatilho recusa `UPDATE` e `DELETE`)

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid PK | UUID v7 |
| `ocorrido_em` | timestamptz(3) | |
| `acao` | text | `<modulo>.<acao>`, ex.: `carteira.ajuste_manual` |
| `ator_tipo` | enum `tipo_ator_auditoria` (`USUARIO`, `CHAVE_API`, `SISTEMA`) | quem fez |
| `ator_id` | uuid null | usuário ou chave |
| `organizacao_id` | uuid null | organização afetada |
| `recurso_tipo`, `recurso_id` | text, text null | alvo da ação |
| `ip` | text null | IP do cliente (proxy confiável) |
| `rastreio` | text null | `requestId` |
| `dados` | jsonb | detalhes sem segredo (campos sensíveis redigidos) |

Índices: `(organizacao_id, ocorrido_em)`, `(recurso_tipo, recurso_id)`.

**Evento de tempo real** (canal Redis `eventos:organizacao:<organizacaoId>`):
`{ "id": "<uuid v7>", "tipo": "pedido.atualizado", "dados": { "id": "<uuid>" } }`.

**Variáveis de ambiente** (nomes; padrões locais no `.env.example`): `NODE_ENV`, `PORTA`,
`API_URL`, `APP_URL`, `LOG_NIVEL`, `LOG_LEGIVEL`, `PROXY_CONFIAVEL_SALTOS`, `BANCO_URL`,
`REDIS_URL`, `CHAVE_MESTRA`, `CHAVE_MESTRA_VERSAO`, `IDEMPOTENCIA_VALIDADE_HORAS`,
`IDEMPOTENCIA_TRAVA_SEGUNDOS`, `LIMITE_AUTENTICACAO_POR_MINUTO`,
`LIMITE_FINANCEIRO_POR_MINUTO`, `LIMITE_API_PUBLICA_POR_MINUTO`, `EMAIL_ADAPTADOR`,
`EMAIL_REMETENTE`, `EMAIL_RESPONDER_PARA`, `SMTP_HOST`, `SMTP_PORTA`, `SMTP_SEGURO`,
`SMTP_USUARIO`, `SMTP_SENHA`, `SES_REGIAO`, `SES_CONFIGURATION_SET`, `S3_ENDPOINT`,
`S3_REGIAO`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`,
`S3_FORCAR_CAMINHO`. As credenciais do SES (`AWS_ACCESS_KEY_ID`,
`AWS_SECRET_ACCESS_KEY`) são lidas pela cadeia padrão do SDK, não pelo esquema.

### Integrações externas

- **Amazon SES v2** (`SendEmail`): só código do adaptador; nenhum teste ou agente chama a
  AWS; credenciais por variável de ambiente, configuradas pelo Gabriel.
- **S3 compatível**: local com SeaweedFS (ver ADR-001.14); produção por configuração.
- **Mailpit**: SMTP local, sem autenticação.

## Dependências

- Docker em execução (compose e Testcontainers).
- Guias `../wabazsms-docs/guias/tecnologias/*.md` (versões conferidas em 02/12/2026) e
  `../wabazsms-docs/guias/integracoes/{amazon-ses,minio}.md`.
- Nenhuma spec anterior.

## Decisões técnicas (ADRs)

### ADR-001.1 — Versões fixadas da stack (atende: RF01, RNF04)
- **Contexto:** DP-18 fixa as majors; a tag `latest` traz Prisma 8 RC e TypeScript 7.
- **Decisão:** Node `>=26.1 <27` (local 26.13), `packageManager` `pnpm@12.25.1`,
  TypeScript 6.0.3, NestJS 12.6.3 (`@nestjs/config` 12.1.1, `@nestjs/swagger` 12.1.3,
  `@nestjs/cli` 12.0.15), Prisma 7.10.1, Zod 4.6.7, Jest 30.5.2 + `@swc/jest` 0.2.39,
  Testcontainers 12.2.2, BullMQ 6.7.10 + `@nestjs/bullmq` 12.0.2 + ioredis 6.1.0, pino
  10.4.0 + nestjs-pino 5.3.2, `@aws-sdk/client-s3` e `@aws-sdk/client-sesv2` 3.1183.0,
  nodemailer 10.6.2, ESLint 10.16.0 + typescript-eslint 8.74.0 +
  eslint-plugin-boundaries 7.4.5, Prettier 3.10.1. Todas exatas no `package.json`.
  _Execução:_ BullMQ 6.7.11, ioredis 6.1.1, AWS SDK 3.1184.0, nodemailer 10.6.3 e globals
  17.15.0 foram publicados há menos de 24 h e o `minimumReleaseAge` do pnpm 12 os recusa;
  ficaram as versões imediatamente anteriores (mesma major e minor).
- **Motivo:** versões conferidas nos guias; faixa exata evita quebra silenciosa.
  Descartado: `latest` (quebra a stack), `^` (instalações diferentes entre máquinas).
- **Consequências:** atualizar é decisão explícita, com nova conferência.

### ADR-001.2 — CommonJS, Jest com SWC e dois projetos de teste (atende: RF01, RF02, RF03)
- **Contexto:** PRD manda Jest; o NestJS 12 recomenda Jest só em projeto CommonJS.
- **Decisão:** projeto CommonJS (`module: nodenext` sem `"type": "module"`), `@swc/jest`
  como transformador, `jest.config.js` com projetos `unitario` (`*.spec.ts`) e
  `integracao` (`*.integracao.spec.ts`, `--runInBand`, Testcontainers no `globalSetup`).
  O `globalSetup` grava as URLs num arquivo temporário ignorado pelo Git, lido por um
  `setupFiles`, porque a herança do `process.env` não é garantida pela documentação.
  _Execução:_ o Jest 30 só carrega os pacotes ESM do Nest 12 (`require(esm)`) com
  `NODE_OPTIONS=--experimental-vm-modules`; os scripts `test*` definem a variável.
- **Motivo:** receita oficial do NestJS; tipos ficam no `typecheck`. Descartado: ESM +
  Vitest (contraria o PRD), ts-jest (lento).
- **Consequências:** `@swc/jest` não checa tipos; o `pnpm check` cobre.

### ADR-001.3 — Variáveis de ambiente em português com padrões locais e trava de produção (atende: RF05, RF06)
- **Contexto:** constituição exige validação na subida; DP-16 exige recusar simulados em
  produção.
- **Decisão:** esquema Zod gerado por função: fora de produção cada variável tem padrão
  local; em produção as obrigatórias não têm padrão. Regras extras de produção: chave
  mestra diferente da chave local de exemplo, e-mail `ses` ou `smtp` autenticado
  (ADR-001.26; antes, só `ses`), `LOG_LEGIVEL=false`,
  e qualquer variável `*_ADAPTADOR` futura diferente de `simulado` (helper
  `adaptadorSemSimuladoEmProducao`). Mensagem de erro só com nomes. Nomes em português
  (`BANCO_URL`, `CHAVE_MESTRA`, `PORTA`), mantendo termos do fornecedor (`S3_ACCESS_KEY_ID`).
- **Motivo:** subir local sem `.env` e nunca subir produção insegura. Descartado:
  `DATABASE_URL` (convenção do projeto é português), padrões também em produção.
- **Consequências:** cada spec que criar variável a acrescenta no esquema e no
  `.env.example`, e avisa o Gabriel.

### ADR-001.4 — Formato de erro (atende: RF07 a RF10)
- **Contexto:** contrato do briefing e skill `logs-erros` deixam `type` e o mapa de status
  para esta spec.
- **Decisão:** `type: "about:blank"` com `title` = frase do status em português (a RFC
  9457 permite localizar); `codigo` estável; `rastreio` = `requestId`; validação em 400
  (DP-23); `REGRA_NEGOCIO` em 422; novo tipo `INDISPONIVEL` (503). No log, o código vai
  no campo `codigoErro`, porque `codigo` é redigido (pode ser código recebido).
- **Motivo:** URI por código exigiria publicar páginas de erro num domínio ainda
  provisório. Descartado: URI própria por código; 422 para validação.
- **Consequências:** o app trata erro pelo `codigo`, nunca pelo `title`.

### ADR-001.5 — Idempotência "reservar, executar, concluir" (atende: RF17 a RF20)
- **Contexto:** a skill `api-publica-webhooks` sugere gravar a chave na mesma transação da
  operação; mas recargas chamam o Mercado Pago, e a skill `database` proíbe chamada
  externa dentro de transação.
- **Decisão:** interceptor `@Idempotente()` + `ServicoIdempotencia`: (1) numa transação
  curta, insere a chave em `EM_PROCESSAMENTO` com `travada_ate = agora +
  IDEMPOTENCIA_TRAVA_SEGUNDOS` (ou reaproveita a linha vencida); (2) executa o
  controlador; (3) grava status e corpo e marca `CONCLUIDA`. Em erro, apaga a chave. A
  chave é UUID, com escopo na organização do contexto, validade de 24 h (DP-22) e hash
  SHA-256 de método + rota + corpo canônico (chaves ordenadas). Chave travada e não
  vencida: 409 `IDEMPOTENCIA_EM_PROCESSAMENTO`. Limpeza das vencidas por Job Scheduler
  (fila `manutencao`, a cada hora).
- **Motivo:** não segura transação aberta durante chamada externa; a proteção final
  contra cobrança duplicada continua no banco (restrição única nos lançamentos, skill
  `carteira-financeiro`). Descartado: tudo numa transação (estoura o `timeout` de 5 s com
  chamada externa), só Redis (dinheiro exige registro durável).
- **Consequências:** se o processo morrer entre executar e concluir, a chave fica travada
  até `travada_ate`; depois a nova tentativa executa e o banco impede o efeito duplicado.

### ADR-001.6 — Gerenciador de transação reentrante com AsyncLocalStorage (atende: RF16, RF24)
- **Decisão:** porta `GerenciadorTransacao` (`emTransacao`, `aposConfirmar`) implementada
  com `$transaction` interativo do Prisma e `AsyncLocalStorage`; repositórios usam
  `TransacaoPrisma.cliente` (cliente da transação corrente ou o cliente base). Chamada
  aninhada participa da externa. `aposConfirmar` roda depois do commit (ou na hora, fora
  de transação) e nunca em rollback.
- **Motivo:** casos de uso com vários repositórios ficam atômicos sem passar `tx` por
  parâmetro. Descartado: passar `tx` explicitamente (vaza Prisma para a aplicação).
- **Consequências:** padrão de 5 s de `timeout` do Prisma vale para toda transação.

### ADR-001.7 — Barramento de eventos com `@nestjs/event-emitter` (atende: RF24)
- **Decisão:** porta `PublicadorEventos`; adaptador com `@nestjs/event-emitter` 12.0.3
  (EventEmitter2), nome do evento = `evento.nome`; dentro de transação, publica em
  `aposConfirmar`. Ouvintes usam `@OnEvent(NOME)`. Efeito que não pode se perder vira job
  BullMQ no ouvinte.
- **Motivo:** pacote oficial do NestJS, compatível com a v12, com descoberta de ouvintes
  por decorator. Descartado: implementação própria (precisaria de descoberta de
  provedores), BullMQ para todo evento (latência e custo para efeitos locais).
- **Consequências:** entrega em processo, sem garantia após queda do processo.

### ADR-001.8 — Hub de tempo real com Redis pub/sub (atende: RF25)
- **Decisão:** `HubTempoRealRedis` implementa `PublicadorTempoReal` e
  `AssinanteTempoReal`: publica em `eventos:organizacao:<id>`; uma conexão assinante por
  processo, com contagem de assinantes por organização (assina no primeiro, cancela no
  último); mensagens validadas com Zod; `assinar` devolve `Observable`.
- **Motivo:** várias instâncias da API recebem o mesmo evento; simples e sem fila.
  Descartado: Redis Streams (precisaria de grupo e confirmação para evento efêmero).
- **Consequências:** evento publicado sem assinante se perde (o app recarrega o estado
  ao reconectar).

### ADR-001.9 — Limite de requisições em janela fixa no Redis (atende: RF21)
- **Decisão:** serviço `LimitadorRequisicoesRedis` (`INCR` + `EXPIRE NX` em `MULTI`,
  chave `limite:<politica>:<identificador>:<janela>`), decorator
  `@LimitarRequisicoes('<politica>')` e interceptor global (roda depois dos guards, então
  conhece usuário, organização e chave). Valores por variável de ambiente (DP-22).
  Identificador ausente (ex.: organização numa rota sem sessão) usa o IP.
- **Motivo:** simples, atômico e compartilhado entre instâncias. Descartado:
  `@nestjs/throttler` com storage Redis comunitário (sem suporte declarado ao NestJS 12).
- **Consequências:** janela fixa permite rajada de até 2× na virada da janela; aceitável.

### ADR-001.10 — CSRF por SameSite=Lax + verificação de `Origin` (atende: RF23)
- **Contexto:** a skill `seguranca` cita token anti-CSRF; o contrato API↔app fixa
  SameSite=Lax + `Origin`.
- **Decisão:** guarda global que, só para POST/PUT/PATCH/DELETE com o cookie
  `wabazsms_sessao`, exige `Origin` (ou origem do `Referer`) igual a `APP_URL`; sem
  cookie (API pública com chave, webhooks) não interfere.
- **Motivo:** recomendação da OWASP (verificação de origem) combinada com SameSite;
  dispensa estado no servidor. Descartado: token sincronizador (exige rota e estado
  extra no app).

### ADR-001.11 — Cabeçalhos de segurança e CORS (atende: RF22)
- **Decisão:** helmet 8.3.0 com CSP `default-src 'none'; frame-ancestors 'none'` na API e
  CSP própria em `/v1/docs` (`'self'` para script, estilo e imagem); HSTS 1 ano;
  `Referrer-Policy: no-referrer`. CORS só `APP_URL`, `credentials: true`. `trust proxy`
  pelo número de saltos `PROXY_CONFIAVEL_SALTOS` (0 local; 1 atrás do proxy do EasyPanel).
  Landings (spec própria) definem a CSP delas.
- **Motivo:** RNF-08 com o mínimo de configuração.

### ADR-001.12 — Cifra AES-256-GCM com versão da chave (atende: RF15)
- **Decisão:** formato texto `v<versao>.<iv>.<tag>.<dados>` (base64url), IV de 12 bytes
  aleatório, tag de 16 bytes, dado associado opcional (`contexto`) para amarrar o segredo
  ao registro. `CHAVE_MESTRA` é base64 de 32 bytes; `CHAVE_MESTRA_VERSAO` inteiro.
- **Motivo:** uma coluna texto por segredo, rotação possível pela versão. Descartado:
  três colunas por segredo (mais schema em cada módulo).
- **Consequências:** decifrar versão desconhecida falha; rotação real exige spec própria.

### ADR-001.13 — UUID v7 nativo do Node (atende: RF14)
- **Decisão:** `GeradorIdUuidV7` com `crypto.randomUUIDv7()` (Node 26.1+) atrás da porta
  `GeradorId`; `RelogioSistema` atrás da porta `Relogio`.
- **Motivo:** ADR-015 sem biblioteca extra. Descartado: pacote `uuid`.

### ADR-001.14 — S3 local com SeaweedFS (atende: RF27, RF31; DP-13)
- **Contexto:** a imagem comunitária do MinIO não é mais mantida. A spec escolheu
  `rustfs/rustfs:1.0.7`, mas nesta máquina o Docker Desktop não conseguiu baixar nenhuma
  imagem (o `docker pull` fica parado no proxy interno), então a escolha precisou ser uma
  imagem mantida **já presente** localmente.
- **Decisão:** `chrislusf/seaweedfs:4.50` em modo `weed mini` (master, volume, filer e
  gateway S3 num processo), API S3 em 9300 e console (Admin UI) em 9301. Tag conferida no
  Docker Hub em 03/12/2026 (ativa; o repositório recebe publicações diárias). As variáveis
  `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` do container criam a identidade admin do S3
  (confirmado no log e com assinatura errada recusada); `-bucket=wabazsms-local` cria o
  bucket na subida e o semeador `BucketLocalSemeador` do `pnpm seed:local` o garante.
  Adaptador `ArmazenamentoS3` com `@aws-sdk/client-s3` 3.1183.0, `forcePathStyle` e
  credenciais explícitas `S3_*` (gravar, ler, `NoSuchKey` e remover conferidos contra o
  container).
- **Motivo:** imagem mantida, verificada funcionando, sem passo manual. Descartado:
  RustFS (não foi possível baixar a imagem nesta noite; continua opção válida), Garage
  (exige `layout assign` e criação de chave por CLI), MinIO comunitário (arquivado).
- **Consequências:** o servidor de produção continua escolha do Gabriel (só variáveis).
  Trocar a imagem local não muda código.

### ADR-001.15 — E-mail por porta com SMTP local e SES em produção (atende: RF26, RF06)
- **Decisão:** porta `EnviadorEmail`; `EnviadorEmailSmtp` (nodemailer) para o Mailpit;
  `EnviadorEmailSes` (`@aws-sdk/client-sesv2` 3.1183.0, `SendEmailCommand`); escolha por
  `EMAIL_ADAPTADOR`. Produção aceita `smtp` só autenticado e com TLS (ADR-001.26, que
  substitui a recusa original de `smtp`). Erro de envio vira `ErroDominio` do
  tipo `INTEGRACAO` (temporário ou definitivo indicado no contexto).
- **Motivo:** DP-16 e guia do SES. O SMTP do SES, descartado aqui por perder o `MessageId`
  e as tags, passou a ser aceito pela ADR-001.26.

### ADR-001.16 — Auditoria imutável no banco (atende: RF28)
- **Decisão:** módulo `auditoria` global; porta `RegistradorAuditoria` em
  `compartilhado/aplicacao`, implementada pelo caso de uso `RegistrarAuditoriaCasoDeUso`;
  repositório só com `inserir`, usando o cliente da transação corrente (a auditoria entra
  na mesma transação da ação). Gatilho `auditoria_imutavel` chama a função reutilizável
  `recusar_alteracao()` (as specs de carteira a reaproveitam em `lancamentos`). Campos
  sensíveis em `dados` são redigidos antes de gravar.
- **Motivo:** skill `database` recomenda proteção no banco. Descartado: confiar só no
  código.

### ADR-001.17 — Prisma: schema multi-arquivo e CLI em produção (atende: RF02, RF31)
- **Decisão:** `prisma.config.ts` aponta `schema: prisma/schema` (um arquivo por módulo;
  `base.prisma` com `generator` e `datasource`), `migrations: prisma/migrations`; cliente
  gerado (`prisma-client`, `moduleFormat = "cjs"`, `typedSql` em preview) em
  `src/compartilhado/infraestrutura/prisma/gerado` (fora do Git). `prisma` e `dotenv`
  são dependências de produção para `pnpm banco:migrar` (`migrate deploy`) rodar no
  container. A URL vem de `BANCO_URL`.
- **Motivo:** cada spec acrescenta o seu arquivo sem conflito. Descartado: schema único
  (conflitos entre specs paralelas), CLI só em desenvolvimento (não migraria no deploy).

### ADR-001.18 — Scripts TypeScript compilados pelo build (atende: RF30, RF32)
- **Decisão:** `src/scripts/*.ts` são compilados pelo `nest build`; `openapi:exportar` e
  `seed:local` rodam `node dist/scripts/...`. O exportador cria a aplicação em modo
  `preview` do NestJS (sem instanciar provedores, logo sem conexões).
- **Motivo:** decorators exigem transpilação (o "type stripping" do Node não suporta).
  Descartado: `ts-node`/`tsx` (dependência extra só para isso).

### ADR-001.19 — Fronteiras de camadas no ESLint (atende: RF04)
- **Decisão:** `eslint-plugin-boundaries` com elementos `dominio`, `aplicacao`,
  `infraestrutura`, `apresentacao` por módulo e as mesmas quatro camadas no
  `compartilhado`. Domínio só usa o próprio domínio e o domínio compartilhado; aplicação
  usa domínio/aplicação próprios e do compartilhado; infraestrutura e apresentação usam
  tudo do próprio módulo e do compartilhado, e a infraestrutura pode usar a **aplicação**
  de outro módulo (contrato público: casos de uso exportados). `no-restricted-imports`
  barra Prisma e Zod em domínio/aplicação e framework no domínio.
- **Motivo:** ADR-002 aplicado por ferramenta; resolve a forma de um módulo consumir
  outro (adaptador na infraestrutura que chama o caso de uso do dono).

### ADR-001.20 — Contexto da requisição (atende: RF10, RF11)
- **Decisão:** `req.contexto` (`requestId`, `ip`, `usuarioId?`, `organizacaoId?`,
  `chaveApiId?`); o serviço `IdentidadeRequisicao` preenche identidade e acrescenta
  `usuarioId`/`organizacaoId` ao log (`PinoLogger.assign`); decorator `@Contexto()`.
- **Motivo:** guards das specs 002 e de API pública têm um único ponto para registrar
  quem é o autor; idempotência, limites e auditoria leem dali.

### ADR-001.21 — Filas: conexão por opções e padrões de retentativa (atende: RF16, RF20)
- **Decisão:** `BullModule.forRootAsync` com opções derivadas de `REDIS_URL`, prefixo
  `bull`, `attempts: 5`, backoff exponencial 2000 ms com `jitter: 0.5`,
  `removeOnComplete: { age: 86400, count: 1000 }`, `removeOnFail: { age: 604800 }`. Cada
  spec registra suas filas com `BullModule.registerQueue` no próprio módulo.
- **Motivo:** guia do BullMQ; conexões geridas pelo próprio BullMQ.

### ADR-001.22 — Docker e compose (atende: RF31)
- **Decisão:** `compose.yaml` com `name: wabazsms`, `postgres:18.6`, `redis:8.10.2`
  (`--appendonly yes --maxmemory-policy noeviction`), `chrislusf/seaweedfs:4.50`,
  `axllent/mailpit:v1.31.4` (com `MP_DATABASE` no volume), volumes nomeados e
  healthchecks; o Testcontainers usa as mesmas imagens de PostgreSQL e Redis
  (`test/integracao/imagens.ts`).
  _Execução:_ a spec previa `postgres:18-alpine`, `redis:8.12-alpine` e
  `mailpit:v1.34.1`, mas o `docker pull` não funcionou nesta máquina; ficaram as tags
  fixas já presentes localmente, todas conferidas no Docker Hub (mesmas majors: PostgreSQL
  18, Redis 8). A imagem da API (`node:26-alpine`) não pôde ser construída aqui pelo mesmo
  motivo.
  `Dockerfile` com estágios `base`, `build`, `dependencias-producao` e final (`USER node`,
  `tini`, `CMD ["node", "dist/main.js"]`), pnpm copiado da imagem oficial.
- **Motivo:** skill `docker`; tags fixas conferidas no Docker Hub.

### ADR-001.23 — Cobertura do `pnpm test` e sufixos de adaptador real (atende: RNF01)
- **Contexto:** a cobertura do `pnpm check` vem só dos testes unitários; repositórios
  Prisma e adaptadores Redis só fazem sentido contra serviços reais e são testados no
  projeto `integracao`.
- **Decisão:** adaptadores que dependem de PostgreSQL ou Redis reais terminam em
  `.prisma.ts` ou `.redis.ts` (semeadores em `.semeador.ts`) e ficam fora do
  `collectCoverageFrom`; o `pnpm test:integration` os cobre. Exemplos:
  `transacao.prisma.ts`, `chave-idempotencia.repositorio.prisma.ts`,
  `hub-tempo-real.redis.ts`, `limitador-requisicoes.redis.ts`,
  `verificador-saude.prisma.ts`.
- **Motivo:** regra única por nome de arquivo, sem lista que cresce a cada spec; evita
  falsos de banco que testariam o falso. Descartado: falsificar Prisma/ioredis nos
  unitários.
- **Consequências:** toda spec nova segue os sufixos e escreve o teste de integração do
  adaptador.

### ADR-001.24 — Ajustes de implementação (atende: RF17, RF22, RF29, RF30)
- **Decisão:** (1) a `rota` da idempotência é o caminho real da requisição sem query (mais
  estrito que o padrão da rota: id diferente é requisição diferente); (2) CORS com origem
  fixa: o cabeçalho `Access-Control-Allow-Origin` é sempre a `APP_URL`, então o navegador de
  outra origem bloqueia a resposta; (3) a CSP de `/v1/docs` permite `style-src
  'unsafe-inline'` porque a página do Swagger UI tem estilo embutido (scripts continuam só
  `'self'`); (4) `GET /v1/saude` responde pelo objeto `Response` (o Nest sobrescreve o
  status com `passthrough`); (5) `pnpm build` roda `prisma generate` antes do `nest build`
  e o `pnpm check` gera o cliente antes de checar (o cliente gerado não vai para o Git);
  (6) a regra `@typescript-eslint/no-unsafe-class-instance-assignment` fica desligada
  (as opções do NestJS são classes usadas como objeto literal na API documentada); (7) o
  resolver de importação do ESLint resolve `.ts`, sem o qual o `boundaries` não checa
  importações relativas.
- **Motivo:** comportamento verificado nos testes de integração e na API rodando.

### ADR-001.25 — Documentação aberta só com a API pública (atende: RF30)
- **Decisão:** `/v1/docs` e `/v1/openapi.json` servem o recorte de `recortarDocumentoPublico`:
  rotas com prefixo `/v1/publica`, os componentes que elas usam (de forma transitiva),
  `ProblemaDetalhado`, `EventoWebhook`, a tag "API pública" e só o esquema de segurança
  `chaveApi`. O `openapi.json` exportado por `pnpm openapi:exportar` continua completo,
  porque é a fonte do Orval do app (lido do disco, não da URL).
- **Motivo:** a página é aberta a qualquer pessoa e o app manda o cliente para ela; o
  documento inteiro mostrava as 114 rotas, entre elas as 31 da plataforma, e mapeava o
  painel interno. As rotas continuam protegidas por sessão e permissão: o recorte reduz a
  exposição, não substitui a autorização.
- **Alternativas:** documentação completa só fora de produção (descartada: o mesmo endereço
  mudaria de conteúdo por ambiente) e um segundo documento interno servido com sessão
  (descartado: ninguém usa hoje; o arquivo exportado já cobre o desenvolvimento).

### ADR-001.26 — SMTP autenticado com TLS aceito em produção (atende: RF06, RF26)
- **Contexto:** a produção usa as credenciais SMTP do Amazon SES que o WABAZ já usa
  (`email-smtp.<região>.amazonaws.com`, porta 587); a ADR-001.15 só aceitava `ses`, que
  exige uma access key do IAM com permissão de envio. Decisão do Gabriel (14/12/2026).
- **Decisão:** em produção, `EMAIL_ADAPTADOR=smtp` é aceito com `SMTP_HOST`, `SMTP_PORTA`,
  `SMTP_USUARIO` e `SMTP_SENHA`; sem usuário e senha a subida é recusada, o que continua
  barrando a configuração do Mailpit. Em produção o transporte usa `requireTLS: true`: na
  porta 587 o e-mail só sai depois do STARTTLS (`opcoesTransporteSmtp`, `email.fabrica.ts`).
  `ses` continua disponível.
- **Motivo:** reaproveitar as credenciais SMTP já em uso, sem criar access key no IAM.
- **Trade-off:** pelo SMTP o identificador guardado é o `Message-ID` do nodemailer, não o
  `MessageId` do SES, e o `SES_CONFIGURATION_SET` e as tags não se aplicam.
- **Alternativas:** manter só `ses` (descartada: exige access key do IAM agora) e aceitar
  SMTP sem TLS (descartada: credencial e conteúdo trafegariam abertos).

## Riscos e trade-offs

- Combinação NestJS 12 CommonJS + Prisma 7 `cjs` não documentada pela Prisma → validada
  nesta spec com testes de integração reais.
- Modo `preview` do NestJS para exportar o OpenAPI pode não cobrir algum provedor
  dinâmico → o exportador falha alto e o README mostra a alternativa (subir a API e
  baixar `/v1/openapi.json`).
- Janela fixa do limitador permite rajada na virada → aceitável para os valores do DP-22.
- S3 local é o SeaweedFS (ADR-001.14) → só ambiente local; produção por configuração.
- Imagem Docker da API não construída nesta máquina (pull bloqueado) → construir no
  primeiro deploy e conferir `pnpm banco:migrar` dentro do container.
- Chave de idempotência travada após queda do processo → expira em
  `IDEMPOTENCIA_TRAVA_SEGUNDOS`; efeito duplicado barrado por restrição única no banco.

## Critérios de aceitação

- [x] (RF01) `pnpm check` termina com sucesso.
- [x] (RF02) `pnpm test:integration` sobe containers, aplica a migração e passa.
- [x] (RF03) `pnpm test` aplica limiar de 80% global e 100% em `dinheiro*`.
- [x] (RF04) Um import proibido entre camadas (teste proposital) é acusado por `pnpm lint`.
- [x] (RF05) A API sobe localmente sem `.env` usando os padrões e o compose.
- [x] (RF06) SE `NODE_ENV=production` sem `BANCO_URL`, ou com a chave mestra local, ou com
  `EMAIL_ADAPTADOR=smtp` sem `SMTP_USUARIO` e `SMTP_SENHA`, ENTÃO a validação falha citando
  só os nomes; com SMTP autenticado, sobe e o transporte exige TLS (testes unitários).
- [x] (RF07, RF09) Erro desconhecido gera 500 Problem Details com `ERRO_INTERNO` e
  `rastreio` (teste).
- [x] (RF08) Corpo inválido gera 400 com `erros` por campo (teste).
- [x] (RF10) `rastreio` = `X-Request-Id`; `X-Request-Id` recebido em formato UUID é
  reaproveitado (teste).
- [x] (RF12) Log de objeto com `senha`, `token`, `cpf`, `authorization` sai com
  `[REDIGIDO]` (teste).
- [x] (RF13) `Dinheiro` com 100% de cobertura.
- [x] (RF15) Cifrar/decifrar ida e volta; dado adulterado, contexto errado e versão
  desconhecida falham (teste).
- [x] (RF16) Rollback não executa `aposConfirmar`; aninhamento participa da externa
  (integração).
- [x] (RF17 a RF20) Repetição devolve a mesma resposta sem reexecutar; corpo diferente
  dá 409; erro libera a chave; sem cabeçalho dá 400 (integração).
- [x] (RF21) A 11ª requisição em 60 s na política `autenticacao` recebe 429 com
  `Retry-After` (integração).
- [x] (RF22) Respostas trazem CSP, HSTS, `nosniff`; CORS só para `APP_URL` (teste).
- [x] (RF23) POST com cookie de sessão e `Origin` estranho recebe 403; sem cookie passa
  (teste).
- [x] (RF24) Evento publicado dentro de transação só chega ao ouvinte após o commit
  (integração).
- [x] (RF25) Evento da organização A chega ao assinante de A e não ao de B (integração).
- [x] (RF26) Adaptadores SMTP e SES montam a mensagem correta com clientes falsos (teste).
- [x] (RF27) Adaptador S3 grava, lê e remove com cliente falso (teste) e o bucket local é
  criado pelo seed.
- [x] (RF28) `UPDATE` e `DELETE` em `auditoria` são recusados pelo banco (integração).
- [x] (RF29) `GET http://localhost:3333/v1/saude` responde 200 `ok` com o compose de pé.
- [x] (RF30) `GET /v1/openapi.json` responde só com rotas `/v1/publica` e o esquema
  `chaveApi`, e `pnpm openapi:exportar` grava o `openapi.json` completo sem banco.
- [x] (RF31) `docker compose up -d` sobe os quatro serviços saudáveis.
- [x] (RF32) `pnpm seed:local` roda os semeadores e recusa banco não local.

## Plano de implementação

1. `package.json`, `pnpm-workspace.yaml`, `tsconfig*.json`, `.swcrc`, `nest-cli.json`,
   `eslint.config.mjs`, `.prettierrc.json`, ignores, `jest.config.js`; `pnpm install`.
2. `compose.yaml`, `.env.example`, `Dockerfile`, `.dockerignore`; subir o compose.
3. `compartilhado/dominio` (Dinheiro, ErroDominio, EventoDominio, campos sensíveis) com
   testes.
4. Configuração (Zod), logs (nestjs-pino), contexto da requisição, filtro de Problem
   Details, pipe de validação.
5. Prisma (schema multi-arquivo, serviço, transação), Redis, BullMQ.
6. Portas transversais e adaptadores (id, relógio, cifrador, eventos, tempo real,
   e-mail, armazenamento).
7. Idempotência, limites, guarda de `Origin`, helmet/CORS no `main.ts`.
8. Módulos `auditoria` e `saude`; migração inicial (`prisma migrate dev`) com gatilho.
9. OpenAPI, scripts `exportar-openapi` e `seed-local`.
10. Testes unitários e de integração; `pnpm check`, `pnpm test:integration`; subir a API
    e conferir `/v1/saude` e `/v1/openapi.json`.
11. `README.md` com execução local e convenções de extensão; ADRs no `.spec/prd.md`.

## Skills relacionadas

- `.agents/skills/arquitetura/` — camadas, portas, eventos, transação.
- `.agents/skills/convencoes/` — nomes, sufixos, variáveis de ambiente.
- `.agents/skills/logs-erros/` — `ErroDominio`, Problem Details, redação.
- `.agents/skills/seguranca/` — CSRF, CORS, cabeçalhos, criptografia, limites.
- `.agents/skills/database/` — schema, migração, transação, auditoria imutável.
- `.agents/skills/filas-tarefas/` — Job Scheduler de limpeza.
- `.agents/skills/api-publica-webhooks/` — `Idempotency-Key`.
- `.agents/skills/carteira-financeiro/` — tipo `Dinheiro`.
- `.agents/skills/tecnologias/{nestjs,prisma,postgresql,redis,bullmq,jest,testcontainers,pino,docker}/`.

## Checklist de autorrevisão da spec

- [x] Nenhum marcador `[NECESSITA CLARIFICAÇÃO]` pendente.
- [x] Todo RF é observável, testável e usa um padrão EARS.
- [x] Todo RF rastreia a uma história de usuário; todo critério rastreia a um RF.
- [x] "Fora do escopo" está preenchido.
- [x] RNF são mensuráveis (sem termos vagos).
- [x] Critérios de aceitação são verificáveis.
- [x] Toda ADR tem motivo e alternativas descartadas.
- [x] A spec não contém código de produção (descreve o quê/porquê, não o como).
- [x] Sem complexidade não justificada (sem "pode vir a precisar").
