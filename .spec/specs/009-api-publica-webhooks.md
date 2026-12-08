# Spec 009 — API pública com chaves de API e webhooks de saída

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`) e os referencia.

| Campo | Valor |
|-------|-------|
| ID | 009 |
| Slug | `api-publica-webhooks` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-07 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Permitir que integradores (como o produto WABAZ) comprem números, acompanhem pedidos e
consultem o saldo de forma programática com chaves de API, e recebam por webhook assinado
os eventos de pedido e de recarga, sem depender do app (HU08 do PRD; RF-API-01 a
RF-API-06).

## Contexto

A fundação (001) já entrega o prefixo `/v1`, o OpenAPI, o `Idempotency-Key`, o limitador
com a política `apiPublica` (120 por minuto por chave, DP-22), o contexto da requisição
com `chaveApiId` e a auditoria com ator `CHAVE_API`. Pedidos (006) e carteira (004) já
têm os casos de uso e publicam os eventos `pedido.numero_obtido`,
`pedido.codigo_recebido`, `pedido.cancelado`, `pedido.expirado` e
`carteira.recarga_confirmada` pelo barramento em processo da 001. Esta spec cria o módulo
`integracoes` (`src/modulos/integracoes`): chaves de API, a autenticação `Authorization:
Bearer` das rotas públicas, os webhooks de saída com fila, assinatura, retentativa e
registro de entregas, e a documentação OpenAPI dessas rotas.

## Escopo

**Dentro do escopo**
- Chaves de API por organização: criar (segredo mostrado uma vez), listar, revogar;
  prefixo identificável; hash; escopos; lista opcional de IPs/CIDR; último uso.
- Autenticação `Authorization: Bearer <chave>` nas rotas públicas `/v1/publica/...`:
  comprar número, consultar pedido, listar pedidos, pedir novo SMS, cancelar, consultar
  saldo, consultar preços.
- Limite por chave (DP-22), `Idempotency-Key` obrigatório onde movimenta dinheiro.
- Webhooks de saída: cadastro de URLs com segredo, escolha de eventos, assinatura
  HMAC-SHA256 com carimbo de tempo, fila com até 8 tentativas e intervalo exponencial,
  registro de entregas e tentativas, reenvio manual, evento de teste, desativação
  automática depois de falhas seguidas.
- Bloqueio de destinos em rede privada ou local (SSRF) em produção.
- OpenAPI das rotas públicas, do esquema de segurança e dos eventos de webhook.
- Auditoria de criação e revogação de chave, cadastro, alteração e remoção de webhook.

**Fora do escopo**
- Ativação na WABA pela API pública (fica para uma versão compatível futura).
- Recarga Pix, landings, equipe e Meta pela API pública.
- OAuth para terceiros, chaves com validade, rotação automática de chave.
- Webhooks de eventos além dos cinco do RF-API-04 (e do evento de teste).
- SDK para integradores.
- `/v2` e qualquer mudança incompatível em `/v1`.
- Telas do app (repositório `wabazsms-app`).

## Histórias de usuário

- **HU01** — Como Admin, quero criar chaves de API com escopos e IPs permitidos e
  revogá-las, para dar ao meu sistema só o acesso necessário. (PRD HU08)
- **HU02** — Como integrador, quero comprar um número, consultar o pedido, pedir novo SMS
  e cancelar pela API, para automatizar a verificação no meu sistema. (PRD HU08)
- **HU03** — Como integrador, quero consultar o saldo e os preços, para decidir antes de
  comprar.
- **HU04** — Como Admin, quero cadastrar URLs de webhook e escolher os eventos, para
  receber o número, o código e o resultado sem ficar consultando. (PRD HU08)
- **HU05** — Como integrador, quero verificar a assinatura e o carimbo de tempo de cada
  webhook, para recusar chamadas falsas e repetidas.
- **HU06** — Como Admin, quero ver as entregas, o resultado de cada tentativa e reenviar
  uma entrega, para diagnosticar falhas na minha integração.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin da organização | Gerencia chaves e webhooks; vê entregas; reenvia |
| Operador e Financeiro | Sem acesso (matriz: "Gerenciar chaves de API e webhooks" só Admin) |
| Integrador (sistema externo) | Chama `/v1/publica/...` com a chave; recebe webhooks |
| Fila de tarefas | Entrega webhooks com retentativa |

## Requisitos Funcionais (EARS)

**Chaves de API**

- **RF01** (HU01) — QUANDO o Admin criar uma chave com nome, escopos e IPs opcionais, o
  sistema DEVE gerar a chave no formato `wsms_<prefixo>_<segredo>`, guardar só o prefixo e
  o hash SHA-256 do segredo, devolver a chave completa uma única vez e registrar a
  auditoria `integracoes.chave_criada`. _(evento)_ (RF-API-02, RF-API-03)
- **RF02** (HU01) — O sistema DEVE listar as chaves da organização ativa com nome, prefixo
  mascarado, escopos, IPs, situação, criador, criação, último uso e IP do último uso, sem
  jamais devolver o segredo ou o hash. _(ubíquo)_
- **RF03** (HU01) — QUANDO o Admin revogar uma chave, o sistema DEVE marcá-la como revogada
  com data e autor, registrar `integracoes.chave_revogada` e recusar qualquer requisição
  com ela a partir da resposta da revogação. _(evento)_
- **RF04** (HU01) — SE a organização já tiver `API_CHAVES_MAXIMO_POR_ORGANIZACAO` (padrão
  20) chaves ativas, ENTÃO o sistema DEVE recusar nova chave com `API_LIMITE_CHAVES`.
  _(indesejado)_

**Autenticação das rotas públicas**

- **RF05** (HU02) — QUANDO uma requisição chegar a `/v1/publica/...` com `Authorization:
  Bearer <chave>`, o sistema DEVE localizar a chave pelo prefixo, comparar o hash em tempo
  constante e, se válida e ativa, executar a operação na organização dona da chave com os
  mesmos casos de uso do app. _(evento)_
- **RF06** (HU02) — SE o cabeçalho faltar, a chave tiver formato inválido, não existir,
  estiver revogada ou o hash não conferir, ENTÃO o sistema DEVE responder 401
  `API_CHAVE_INVALIDA` (ou `API_CHAVE_AUSENTE` sem cabeçalho) sem dizer qual foi o motivo.
  _(indesejado)_
- **RF07** (HU01) — ONDE a chave tiver lista de IPs, SE o IP real do cliente (proxy
  confiável da 001) não estiver na lista, ENTÃO o sistema DEVE responder 403
  `API_IP_NAO_PERMITIDO` e registrar aviso no log com o prefixo da chave. _(opcional)_
- **RF08** (HU02) — SE a chave não tiver o escopo exigido pela rota, ENTÃO o sistema DEVE
  responder 403 `API_ESCOPO_INSUFICIENTE`. _(indesejado)_
- **RF09** (HU02) — SE o usuário que criou a chave não for mais membro ativo com perfil
  Admin da organização, ou a organização estiver bloqueada, ENTÃO o sistema DEVE recusar a
  requisição (401 `API_CHAVE_INVALIDA` ou 403 `ORGANIZACAO_BLOQUEADA`). _(indesejado)_
- **RF10** (HU02) — O sistema DEVE limitar cada chave a `LIMITE_API_PUBLICA_POR_MINUTO`
  (padrão 120) requisições por minuto e cada IP a `LIMITE_API_PUBLICA_FALHAS_POR_MINUTO`
  (padrão 30) autenticações recusadas por minuto, respondendo 429
  `LIMITE_REQUISICOES_EXCEDIDO` com `Retry-After`. _(ubíquo)_ (RNF-06, DP-22)
- **RF11** (HU01) — QUANDO uma chave for usada com sucesso, o sistema DEVE atualizar o
  último uso e o IP no máximo uma vez por minuto por chave. _(evento)_
- **RF12** (HU02) — O sistema NÃO DEVE aceitar cookie de sessão nas rotas `/v1/publica` nem
  chave de API nas rotas do app. _(ubíquo)_

**Rotas públicas**

- **RF13** (HU02) — QUANDO o integrador pedir `POST /v1/publica/pedidos` com escopo
  `NUMEROS_COMPRAR` e `Idempotency-Key`, o sistema DEVE criar o pedido como o app faz
  (spec 006) e devolver a mesma representação de pedido, sem nome de provedor. _(evento)_
- **RF14** (HU02) — O sistema DEVE oferecer consulta de um pedido e listagem paginada com
  filtros de status, nível e período (escopo `PEDIDOS_LER`), pedido de novo SMS e
  cancelamento (escopo `NUMEROS_COMPRAR`; cancelamento com `Idempotency-Key`), consulta de
  saldo (escopo `CARTEIRA_LER`) e de preços por nível (qualquer chave válida). _(ubíquo)_
- **RF15** (HU02) — SE uma rota pública que movimenta dinheiro for chamada sem
  `Idempotency-Key`, ENTÃO o sistema DEVE responder 400 `IDEMPOTENCIA_CHAVE_AUSENTE`.
  _(indesejado)_ (RF-API-06)
- **RF16** (HU02) — O sistema DEVE registrar na auditoria as ações de dinheiro feitas pela
  API com ator `CHAVE_API` e o id da chave. _(ubíquo)_ (RF-AUD-01)

**Webhooks de saída: cadastro**

- **RF17** (HU04) — QUANDO o Admin cadastrar um webhook com URL, descrição e eventos, o
  sistema DEVE validar a URL, gerar o segredo `whsec_<aleatório>`, guardá-lo cifrado,
  devolvê-lo uma única vez e registrar `integracoes.webhook_criado`. _(evento)_
- **RF18** (HU04) — SE a URL não for `https:` (em produção), tiver usuário ou senha, apontar
  para `localhost`, IP literal privado, reservado ou de loopback, ou passar de 2048
  caracteres, ENTÃO o sistema DEVE recusá-la com `WEBHOOK_URL_NAO_PERMITIDA`.
  _(indesejado)_
- **RF19** (HU04) — O sistema DEVE permitir listar, consultar, alterar URL, descrição,
  eventos e situação (ativo/inativo), rotacionar o segredo (novo segredo mostrado uma vez)
  e remover webhooks, até `WEBHOOKS_MAXIMO_POR_ORGANIZACAO` (padrão 10). _(ubíquo)_

**Webhooks de saída: entrega**

- **RF20** (HU04) — QUANDO ocorrer `pedido.numero_obtido`, `pedido.codigo_recebido`,
  `pedido.cancelado`, `pedido.expirado` ou `carteira.recarga_confirmada` numa organização,
  o sistema DEVE criar uma entrega por webhook ativo inscrito naquele evento, com um id de
  evento único e o mesmo para todos os webhooks, e enfileirá-la. _(evento)_ (RF-API-04)
- **RF21** (HU05) — O sistema DEVE enviar cada entrega por `POST` com corpo JSON e os
  cabeçalhos `X-WabazSMS-Evento`, `X-WabazSMS-Evento-Id`, `X-WabazSMS-Entrega-Id`,
  `X-WabazSMS-Timestamp` (segundos Unix) e `X-WabazSMS-Assinatura: v1=<hex>`, em que a
  assinatura é HMAC-SHA256, com o segredo do webhook, de `<timestamp>.<corpo exato>`.
  _(ubíquo)_
- **RF22** (HU06) — O sistema DEVE considerar entregue só a resposta 2xx em até
  `WEBHOOKS_TEMPO_LIMITE_MS` (padrão 10 000), sem seguir redirecionamentos, e DEVE gravar
  cada tentativa com número, status HTTP, duração, erro resumido e horário. _(ubíquo)_
  (RF-API-05)
- **RF23** (HU06) — SE uma tentativa falhar, ENTÃO o sistema DEVE tentar de novo até 8
  tentativas no total, com espera exponencial a partir de `WEBHOOKS_ATRASO_INICIAL_MS`
  (padrão 30 000: 30 s, 1, 2, 4, 8, 16 e 32 min), e marcar a entrega como `FALHOU` depois
  da última. _(indesejado)_ (DP-22)
- **RF24** (HU06) — SE um webhook acumular `WEBHOOKS_FALHAS_PARA_DESATIVAR` (padrão 10)
  entregas seguidas com `FALHOU`, ENTÃO o sistema DEVE desativá-lo com o motivo, notificar
  os Admins no app e parar de criar entregas para ele; uma entrega com sucesso zera a
  contagem. _(indesejado)_
- **RF25** (HU06) — QUANDO o Admin pedir o reenvio de uma entrega, o sistema DEVE
  enfileirá-la de novo com o mesmo id de evento e corpo, começando um novo ciclo de até 8
  tentativas, e registrar as tentativas na mesma entrega. _(evento)_
- **RF26** (HU04) — QUANDO o Admin pedir o teste de um webhook, o sistema DEVE criar uma
  entrega do evento `webhook.teste` e enfileirá-la. _(evento)_
- **RF27** (HU04) — SE, no envio, algum endereço resolvido do host for privado, reservado
  ou de loopback e `WEBHOOKS_PERMITIR_REDE_PRIVADA` não estiver ligado, ENTÃO o sistema
  DEVE abortar a tentativa sem conectar e registrá-la com o erro "destino não permitido".
  _(indesejado)_
- **RF28** (HU04) — O corpo do webhook NÃO DEVE conter nome de provedor, segredo, CPF, CNPJ
  ou dado pessoal além do necessário; o código recebido vai só no evento
  `pedido.codigo_recebido` e nunca no log. _(ubíquo)_

**Documentação**

- **RF29** (HU02, HU05) — O sistema DEVE documentar no OpenAPI as rotas `/v1/publica`, o
  esquema de segurança `chaveApi` (Bearer), os códigos de erro de cada rota, o formato dos
  eventos de webhook e o algoritmo de verificação da assinatura. _(ubíquo)_ (RF-API-01)

## Requisitos Não-Funcionais

- **RNF01** — Autenticação por chave acrescenta P95 ≤ 20 ms à requisição (uma busca por
  prefixo indexado; sem argon2).
- **RNF02** — Rotas públicas de leitura: P95 ≤ 300 ms (RNF-01 do PRD).
- **RNF03** — Do evento de domínio ao primeiro `POST` do webhook: P95 ≤ 3 s.
- **RNF04** — Entrega "pelo menos uma vez": cada evento tem `id` UUID v7 estável entre
  tentativas e reenvios para o integrador descartar duplicata.
- **RNF05** — Entregas e tentativas guardadas por `WEBHOOKS_RETENCAO_DIAS` (padrão 30)
  dias e apagadas por rotina diária; chaves revogadas permanecem para auditoria.
- **RNF06** — Segredos dos webhooks cifrados com o `Cifrador` da 001; segredo e chave
  nunca em log (RNF-10); o log da entrega traz webhook, entrega, tentativa, status e
  duração, nunca o corpo.
- **RNF07** — Cobertura 100% em `ChaveApi` (formato, verificação), no assinador e no
  validador de destino (SSRF); ≥ 80% no módulo.

## Design técnico

Módulo `src/modulos/integracoes` (skill `arquitetura`).

- **Domínio:** `ChaveApi` (formato, escopos, IPs, revogação), objetos de valor
  `EscopoChaveApi` (`NUMEROS_COMPRAR`, `PEDIDOS_LER`, `CARTEIRA_LER`), `ListaIps`
  (IPv4/IPv6 e CIDR), `UrlWebhook` (regras do RF18), `TipoEventoWebhook`; `WebhookSaida`
  (eventos, ativo, falhas seguidas, desativação); `EntregaWebhook` (estado `PENDENTE`,
  `ENTREGUE`, `FALHOU`; tentativas); `IntegracoesErros`.
- **Aplicação:** `CriarChaveApi`, `ListarChavesApi`, `RevogarChaveApi`,
  `AutenticarChaveApi` (usado pela guarda), `CriarWebhook`, `ListarWebhooks`,
  `ObterWebhook`, `AtualizarWebhook`, `RotacionarSegredoWebhook`, `RemoverWebhook`,
  `TestarWebhook`, `RegistrarEventoParaWebhooks` (cria entregas), `EntregarWebhook`
  (uma tentativa), `ListarEntregasWebhook`, `ObterEntregaWebhook`, `ReenviarEntregaWebhook`,
  `LimparEntregasAntigas`.
- **Portas:** repositórios (`ChaveApiRepositorio`, `WebhookSaidaRepositorio`,
  `EntregaWebhookRepositorio`), `ClienteHttpWebhookPorta` (envio com validação de destino),
  `ConsultaPedidosPorta` e `ConsultaCarteiraPorta` (montam os dados do evento a partir dos
  casos de uso exportados pela 006 e pela 004), `MembrosConsultaPorta` (criador ainda é
  Admin ativo, 003), e as transversais da 001 (`Cifrador`, `GeradorId`, `Relogio`,
  `RegistradorAuditoria`, `LimitadorRequisicoes`) e da 003 (`CriarNotificacao`).
- **Infraestrutura:** repositórios Prisma; `ClienteHttpWebhookNode` (`node:https` e
  `node:http` com `lookup` próprio que resolve o DNS e recusa endereço privado antes de
  conectar, sem seguir redirecionamento, tempo limite); `GuardaChaveApi`; ouvintes
  `@OnEvent` dos cinco eventos; processadores BullMQ.
- **Apresentação:** `ChavesApiControlador` e `WebhooksControlador` (`/v1/integracoes`,
  sessão, Admin, guarda de `Origin`); `PublicaPedidosControlador`,
  `PublicaCarteiraControlador`, `PublicaPrecosControlador` (`/v1/publica`, só chave).

### Autenticação (RF05 a RF12)

1. `GuardaChaveApi` atua só nas rotas `/v1/publica` (decorator `@AutenticacaoChaveApi()`);
   a guarda de sessão da 002 ignora essas rotas e a guarda de `Origin` da 001 não age sem
   cookie.
2. Lê `Authorization`, valida o formato
   `^wsms_[0-9a-f]{12}_[A-Za-z0-9_-]{43}$`, busca por prefixo, calcula SHA-256 do segredo e
   compara com `timingSafeEqual`.
3. Confere revogação, IP (RF07), situação da organização e do criador (RF09) e o escopo
   do decorator `@EscoposChaveApi(...)` (RF08).
4. Preenche `req.contexto` com `organizacaoId` da chave, `chaveApiId` e `usuarioId` do
   criador da chave (os casos de uso da 006 e da 004 continuam exigindo um usuário).
5. Falha de autenticação incrementa o contador por IP (`limite:apiPublicaFalhas:<ip>`);
   acima do limite, responde 429 antes de consultar o banco.

### Entrega de webhooks (RF20 a RF27)

1. Ouvinte `@OnEvent` recebe o evento de domínio já confirmado (a 001 publica depois do
   commit) e chama `RegistrarEventoParaWebhooks`, que monta o corpo (consulta o pedido ou a
   recarga), gera o `eventoId` (UUID v7) e, numa transação, cria uma `entregas_webhook` por
   webhook ativo inscrito (único por webhook + evento de origem) e, em `aposConfirmar`,
   enfileira `entregar-webhook` com `jobId` `entregar-webhook-<entregaId>`.
2. O corpo é serializado uma vez e gravado como texto (`corpo`); o envio assina e envia
   esse texto exato.
3. `EntregarWebhook` (fila `webhooks-entrega`, `attempts` 8, backoff exponencial
   `WEBHOOKS_ATRASO_INICIAL_MS`): decifra o segredo, calcula a assinatura com o carimbo do
   momento, envia, grava a tentativa e lança erro comum em falha para a retentativa. Na
   última tentativa sem sucesso, marca `FALHOU` e atualiza `falhas_seguidas` do webhook
   (RF24). Webhook inativo ou removido: entrega termina `FALHOU` com motivo, sem enviar.
4. Reenvio: muda a entrega para `PENDENTE` e enfileira `entregar-webhook` com `jobId`
   `reenviar-webhook-<entregaId>-<n>` (n = número de reenvios).
5. Rotina diária (`webhooks-limpeza`, 04:00 `America/Sao_Paulo`) apaga entregas e
   tentativas com mais de `WEBHOOKS_RETENCAO_DIAS`.

O barramento da 001 é em processo (ADR-001.7 da 001): se o processo cair entre o commit do
pedido e a criação da entrega, o evento se perde. Risco aceito nesta versão (ver Riscos);
o integrador pode reconciliar pela consulta de pedidos.

### Contratos (API / dados)

**Gestão (sessão, permissão `integracoes.gerenciar` = Admin; nome proposto, usar o da 003
se já existir outro para o mesmo papel):**

| Método e rota | Corpo | Resposta |
|---|---|---|
| `GET /v1/integracoes/chaves-api` | — | 200 `{ itens: ChaveApiResposta[] }` |
| `POST /v1/integracoes/chaves-api` | `{ nome (2..80), escopos: EscopoChaveApi[] (1..3), ipsPermitidos?: string[] (0..20) }` | 201 `ChaveApiCriadaResposta` |
| `POST /v1/integracoes/chaves-api/{id}/revogar` | — | 200 `ChaveApiResposta` |
| `GET /v1/integracoes/webhooks` | — | 200 `{ itens: WebhookResposta[] }` |
| `POST /v1/integracoes/webhooks` | `{ url, descricao? (≤120), eventos: TipoEventoWebhook[] (1..5) }` | 201 `WebhookCriadoResposta` |
| `GET /v1/integracoes/webhooks/{id}` | — | 200 `WebhookResposta` |
| `PATCH /v1/integracoes/webhooks/{id}` | `{ url?, descricao?, eventos?, ativo? }` | 200 `WebhookResposta` (reativar zera `falhasSeguidas`) |
| `POST /v1/integracoes/webhooks/{id}/segredo/rotacionar` | — | 200 `{ segredo }` |
| `DELETE /v1/integracoes/webhooks/{id}` | — | 204 |
| `POST /v1/integracoes/webhooks/{id}/testar` | — | 202 `{ entregaId }` |
| `GET /v1/integracoes/webhooks/{id}/entregas` | query `status`, `tipoEvento`, `pagina`, `tamanho` | 200 paginado `EntregaWebhookResumo` |
| `GET /v1/integracoes/webhooks/{id}/entregas/{entregaId}` | — | 200 `EntregaWebhookDetalhe` (com tentativas e corpo enviado) |
| `POST /v1/integracoes/webhooks/{id}/entregas/{entregaId}/reenviar` | — | 202 `{ entregaId }` |

`ChaveApiCriadaResposta` (única resposta com o segredo):

```json
{
  "id": "0193...", "nome": "Integração WABAZ", "prefixo": "wsms_3f9a1c2b7d40",
  "chave": "wsms_3f9a1c2b7d40_Jq3...43 caracteres...",
  "escopos": ["NUMEROS_COMPRAR", "PEDIDOS_LER", "CARTEIRA_LER"],
  "ipsPermitidos": ["203.0.113.10", "198.51.100.0/24"],
  "criadaEm": "2026-12-03T12:00:00.000Z",
  "aviso": "Copie a chave agora. Por segurança, ela não será mostrada de novo."
}
```

`ChaveApiResposta`: `{ id, nome, prefixo, escopos, ipsPermitidos, situacao ("ATIVA" |
"REVOGADA"), criadaPor: { id, nome }, criadaEm, revogadaEm, ultimoUsoEm, ultimoUsoIp }`.

`WebhookResposta`: `{ id, url, descricao, eventos, ativo, falhasSeguidas,
desativadoMotivo, desativadoEm, criadoEm, atualizadoEm }`; `WebhookCriadoResposta`
acrescenta `segredo` (`whsec_` + 43 caracteres base64url).

**Rotas públicas (`Authorization: Bearer`, tag OpenAPI "API pública"):**

| Método e rota | Escopo | Idempotência | Resposta |
|---|---|---|---|
| `POST /v1/publica/pedidos` | `NUMEROS_COMPRAR` | obrigatória | 201 pedido (mesmo esquema de resposta da 006) |
| `GET /v1/publica/pedidos` | `PEDIDOS_LER` | — | 200 `{ itens, total, pagina, tamanho }`; filtros `status`, `nivel`, `de`, `ate` |
| `GET /v1/publica/pedidos/{id}` | `PEDIDOS_LER` | — | 200 pedido |
| `POST /v1/publica/pedidos/{id}/novo-sms` | `NUMEROS_COMPRAR` | opcional | 200 pedido |
| `POST /v1/publica/pedidos/{id}/cancelar` | `NUMEROS_COMPRAR` | obrigatória | 200 pedido |
| `GET /v1/publica/carteira/saldo` | `CARTEIRA_LER` | — | 200 `{ saldoDisponivelCentavos, saldoReservadoCentavos }` (mesmos campos da 004) |
| `GET /v1/publica/precos` | qualquer | — | 200 `{ itens: [{ nivel, precoCentavos, disponivel }] }` (da 006) |

O corpo de `POST /v1/publica/pedidos` é `{ nivel }` (mesmo campo da 006), sem
`ativacaoWaba` (campo desconhecido é recusado).

**Evento de webhook (corpo):**

```json
{
  "id": "0193b2c4-...",
  "tipo": "pedido.codigo_recebido",
  "criadoEm": "2026-12-03T12:01:30.123Z",
  "organizacaoId": "0193...",
  "dados": {
    "pedido": { "id": "0193...", "nivel": "SILVER", "status": "CODIGO_RECEBIDO",
                "numeroTelefone": "+5511988427310", "codigoRecebido": "482915",
                "precoCentavos": 1300, "criadoEm": "...", "atualizadoEm": "..." }
  }
}
```

- `pedido.*`: `dados.pedido` com os campos públicos do pedido da 006 (sem provedor, sem
  custo, sem texto do SMS); `codigoRecebido` só em `pedido.codigo_recebido`.
- `carteira.recarga_confirmada`: `dados.recarga = { id, valorCentavos, confirmadaEm }` e
  `dados.saldoDisponivelCentavos`.
- `webhook.teste`: `dados = { mensagem: "Teste de webhook do WabazSMS." }`.

**Cabeçalhos de cada entrega:** `Content-Type: application/json`, `User-Agent:
WabazSMS-Webhooks/1`, `X-WabazSMS-Evento`, `X-WabazSMS-Evento-Id`,
`X-WabazSMS-Entrega-Id`, `X-WabazSMS-Timestamp`, `X-WabazSMS-Assinatura: v1=<hex>`.
Verificação recomendada ao integrador (documentada no OpenAPI): recalcular
`HMAC-SHA256(segredo, timestamp + "." + corpoBruto)`, comparar em tempo constante,
recusar carimbo com mais de 5 minutos de diferença e descartar `X-WabazSMS-Evento-Id` já
processado.

**Erros:** `API_CHAVE_AUSENTE` (401), `API_CHAVE_INVALIDA` (401), `API_IP_NAO_PERMITIDO`
(403), `API_ESCOPO_INSUFICIENTE` (403), `API_LIMITE_CHAVES` (422),
`API_CHAVE_NAO_ENCONTRADA` (404), `API_IPS_INVALIDOS` (400), `WEBHOOK_URL_NAO_PERMITIDA`
(400), `WEBHOOK_LIMITE` (422), `WEBHOOK_NAO_ENCONTRADO` (404),
`WEBHOOK_ENTREGA_NAO_ENCONTRADA` (404), `WEBHOOK_INATIVO` (422, testar ou reenviar em
webhook inativo), `ORGANIZACAO_BLOQUEADA` (403, da 003/010), além dos erros da 006 e da
004 nas rotas públicas e de `IDEMPOTENCIA_*` e `LIMITE_REQUISICOES_EXCEDIDO` da 001.

**Modelo de dados** (`prisma/schema/integracoes.prisma`):

- `chaves_api`: `id`, `organizacao_id`, `nome`, `prefixo` (único, 12 hex), `hash_segredo`
  (SHA-256 hex), `escopos` (`EscopoChaveApi[]`), `ips_permitidos` (`text[]`),
  `criada_por_usuario_id`, `criada_em`, `revogada_em?`, `revogada_por_usuario_id?`,
  `ultimo_uso_em?`, `ultimo_uso_ip?`. Índice (`organizacao_id`, `criada_em`).
- `webhooks_saida`: `id`, `organizacao_id`, `url`, `descricao?`, `eventos` (`text[]`),
  `segredo_cifrado` (formato do `Cifrador` da 001), `ativo`, `falhas_seguidas` (int),
  `desativado_motivo?`, `desativado_em?`, `criado_por_usuario_id`, `criado_em`,
  `atualizado_em`. Índice (`organizacao_id`, `ativo`).
- `entregas_webhook`: `id`, `organizacao_id`, `webhook_id` (FK, cascade), `evento_id`
  (UUID v7 do evento), `evento_origem` (texto `<nome do evento>:<id do recurso>:<ocorridoEm ISO>`),
  `tipo_evento`, `corpo` (texto exato enviado), `status` (`StatusEntregaWebhook`),
  `tentativas` (int), `reenvios` (int), `ultimo_status_http?`, `ultimo_erro?`,
  `entregue_em?`, `criado_em`, `atualizado_em`. Único (`webhook_id`, `evento_origem`).
  Índices (`webhook_id`, `criado_em`), (`criado_em`) para a limpeza.
- `tentativas_entrega_webhook`: `id`, `entrega_id` (FK, cascade), `numero`,
  `status_http?`, `duracao_ms`, `erro?` (≤ 300, sem corpo da resposta), `iniciada_em`.

**Filas:** `webhooks-entrega` (`entregar-webhook`), agendador `webhooks-limpeza`.

**Auditoria:** `integracoes.chave_criada`, `integracoes.chave_revogada`,
`integracoes.webhook_criado`, `integracoes.webhook_atualizado`,
`integracoes.webhook_segredo_rotacionado`, `integracoes.webhook_removido`,
`integracoes.webhook_desativado` (ator `SISTEMA`); ações de dinheiro pela API com ator
`CHAVE_API` (gravadas pelos casos de uso da 006 a partir do `req.contexto`).

**Notificação:** `integracoes.webhook_desativado` para os Admins.

**Variáveis de ambiente:** `API_CHAVES_MAXIMO_POR_ORGANIZACAO`,
`LIMITE_API_PUBLICA_FALHAS_POR_MINUTO`, `WEBHOOKS_MAXIMO_POR_ORGANIZACAO`,
`WEBHOOKS_TEMPO_LIMITE_MS`, `WEBHOOKS_TENTATIVAS` (padrão 8), `WEBHOOKS_ATRASO_INICIAL_MS`,
`WEBHOOKS_FALHAS_PARA_DESATIVAR`, `WEBHOOKS_RETENCAO_DIAS`, `WEBHOOKS_CONCORRENCIA` (padrão 10),
`WEBHOOKS_PERMITIR_REDE_PRIVADA` (padrão `false`; o esquema Zod recusa `true` com
`NODE_ENV=production`; o `.env.example` local usa `true` para testar com um receptor local).
`LIMITE_API_PUBLICA_POR_MINUTO` já existe na 001.

**Endereços recusados (RF18, RF27):** IPv4 `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`,
`127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.0.0.0/24`, `192.168.0.0/16`,
`198.18.0.0/15`, `224.0.0.0/4`, `240.0.0.0/4`; IPv6 `::/128`, `::1/128`, `fc00::/7`,
`fe80::/10`, `ff00::/8` e endereços IPv4 mapeados (`::ffff:0:0/96`) com o IPv4 nas faixas
acima. Implementado com `node:net` (`BlockList`), sem dependência.

### Integrações externas

Nenhuma integração com terceiro definido: os destinos são URLs dos clientes. Nos testes,
o receptor é um servidor `node:http` local com `WEBHOOKS_PERMITIR_REDE_PRIVADA=true`.

## Dependências

- **001:** `/v1`, OpenAPI, `@Idempotente()`, `@LimitarRequisicoes('apiPublica')`,
  `req.contexto` com `chaveApiId`, `Cifrador`, `RegistradorAuditoria` (ator `CHAVE_API`),
  `PublicadorEventos` (`@OnEvent`), `GerenciadorTransacao` (`aposConfirmar`), BullMQ.
- **002:** sessão e 2FA do Admin nas rotas de gestão; a guarda de sessão precisa ignorar
  as rotas marcadas com `@AutenticacaoChaveApi()`.
- **003:** permissão do Admin, situação da organização, membro ativo, `CriarNotificacao`.
- **004:** saldo e evento `carteira.recarga_confirmada` com consulta da recarga.
- **006:** casos de uso de pedido (criar, consultar, listar, novo SMS, cancelar, preços) e
  eventos de pedido.
- Nenhuma dependência npm nova (`node:crypto`, `node:net`, `node:https`).

## Decisões técnicas (ADRs)

### ADR-001 — Rotas públicas em `/v1/publica`, separadas das rotas do app (atende: RF05, RF12, RF13, RF14)
- **Contexto:** o app usa sessão por cookie com verificação de `Origin`; a API pública usa
  chave. As duas autenticações na mesma rota exigiriam mudar a guarda global da 002.
- **Decisão:** controladores próprios em `/v1/publica/...` que chamam os mesmos casos de
  uso do app; cada rota aceita só um tipo de autenticação.
- **Motivo:** nada de sessão e chave misturadas na mesma requisição; limite, escopo e
  documentação próprios. Descartado: mesma rota com as duas autenticações (risco de
  confusão de contexto e CSRF por engano).
- **Consequências:** duas rotas para a mesma operação; o OpenAPI as separa por tag.

### ADR-002 — Chave `wsms_<prefixo>_<segredo>` com hash SHA-256 (atende: RF01, RF05, RF06)
- **Contexto:** RF-API-03 manda guardar só hash; a chave precisa ser achada rápido.
- **Decisão:** prefixo de 12 hex (6 bytes aleatórios, não secreto, único) e segredo de 32
  bytes em base64url; guarda SHA-256 do segredo; compara com `timingSafeEqual`.
- **Motivo:** segredo com 256 bits de entropia não precisa de hash lento; o prefixo
  `wsms_` permite que ferramentas de varredura de segredos reconheçam a chave. Descartado:
  argon2 (custo por requisição sem ganho para segredo aleatório) e chave cifrada
  reversível.
- **Consequências:** chave perdida não se recupera; o Admin cria outra.

### ADR-003 — Chave age em nome de quem a criou (atende: RF09, RF13, RF16)
- **Contexto:** os casos de uso de pedido exigem um usuário; o PRD não define o ator da
  API.
- **Decisão:** a requisição por chave usa o `usuarioId` do criador e grava `chaveApiId` no
  contexto e na auditoria; se o criador deixar de ser Admin ativo, a chave para de
  funcionar.
- **Motivo:** nenhuma mudança no modelo de pedidos da 006 e nenhuma chave "órfã" com
  poderes de quem já saiu. Descartado: coluna de origem nos pedidos (mexe na 006) e chave
  sem usuário (quebra a listagem por usuário do RF-PED-12).
- **Consequências:** quando um Admin sai, as integrações dele param; outro Admin cria
  chaves novas.

### ADR-004 — Assinatura `v1=` sobre `timestamp.corpo` com cabeçalhos `X-WabazSMS-*` (atende: RF21)
- **Contexto:** a skill pede carimbo de tempo no texto assinado e nomes de cabeçalho
  definidos na spec.
- **Decisão:** cabeçalhos do RF21; HMAC-SHA256 hex de `<timestamp>.<corpo>`; versão
  `v1=` para permitir algoritmo novo sem quebrar.
- **Motivo:** padrão conhecido (Stripe e outros) e fácil de verificar. Descartado:
  assinar só o corpo (permite repetição) e JWT no cabeçalho (mais complexo para o
  integrador).
- **Consequências:** o integrador precisa do corpo bruto para verificar.

### ADR-005 — Entrega com 8 tentativas, desativação após 10 entregas falhas seguidas (atende: RF23, RF24)
- **Contexto:** DP-22 fixa até 8 tentativas com intervalo exponencial; a desativação não
  tem número no PRD.
- **Decisão:** 8 tentativas a partir de 30 s (cerca de 1 h no total); 10 entregas
  seguidas com `FALHOU` desativam o webhook; tudo configurável.
- **Motivo:** cobre quedas curtas do integrador sem acumular fila infinita para um destino
  morto. Descartado: desativar por tempo (exige rotina extra) e nunca desativar.
- **Consequências:** o Admin reativa e reenvia as entregas falhas.

### ADR-006 — Proteção contra SSRF no cadastro e na conexão (atende: RF18, RF27)
- **Contexto:** a URL é do cliente; validar só no cadastro deixa passar DNS que muda de
  endereço (rebinding).
- **Decisão:** cadastro recusa esquemas, credenciais e IPs literais proibidos; o envio usa
  `node:https`/`node:http` com `lookup` próprio que recusa qualquer endereço resolvido
  proibido antes de conectar, sem seguir redirecionamentos.
- **Motivo:** fecha rebinding e redirecionamento sem dependência. Descartado: `fetch` com
  `undici` (precisaria instalar `undici` para trocar o `lookup`) e validar só no cadastro.
- **Consequências:** em ambiente local, testar com receptor local exige
  `WEBHOOKS_PERMITIR_REDE_PRIVADA=true`, proibido em produção.

### ADR-007 — Corpo serializado uma vez e guardado (atende: RF21, RF25, RNF04)
- **Contexto:** reserializar o objeto pode mudar a ordem dos campos e invalidar a
  assinatura (anti-padrão da skill).
- **Decisão:** o corpo é gerado na criação da entrega, gravado como texto e reenviado
  igual; só o carimbo e a assinatura mudam por tentativa.
- **Motivo:** reenvio idêntico e auditável. Descartado: montar o corpo a cada tentativa
  (dados podem ter mudado).
- **Consequências:** entregas ocupam espaço; a limpeza de 30 dias limita.

### ADR-008 — Portas próprias para os módulos vizinhos, com teste de contrato (atende: RF13, RF14, RF20)
- **Decisão:** `integracoes` tem portas e adaptadores para pedidos, carteira, organizações, identidade e notificações; os casos de uso públicos só delegam; `integracoes.contratos.spec.ts` confere que as cópias de enums e esquemas seguem iguais às da 006 e da 004.
- **Motivo:** respeita a fronteira de camadas sem duplicar regra. Descartado: importar o domínio dos outros módulos (proibido pelo ESLint).

### ADR-009 — Política de acesso `CHAVE_API` ligada à guarda (atende: RF05, RF12)
- **Decisão:** `@AutenticacaoChaveApi()` marca a política `CHAVE_API`, aplica `GuardaChaveApi` (na apresentação), o limite `apiPublica` e o esquema OpenAPI `chaveApi`; a `SessaoGuarda` e a `GuardaOrigem` não atuam nessas rotas; Bearer numa rota do app segue 401 da 002.
- **Motivo:** a política só existe junto da guarda, então nenhuma rota pública fica aberta. Descartado: guarda de chave global olhando o prefixo da URL.

### ADR-010 — Idempotência opcional no novo SMS (atende: RF14, RF15)
- **Decisão:** `@Idempotente({ opcional: true })` no `novo-sms`; obrigatória em criar pedido e cancelar.
- **Motivo:** o novo SMS não movimenta dinheiro. Descartado: exigir a chave em todas as rotas de escrita.

### ADR-011 — Falha de autenticação sem pista de tempo (atende: RF06, RF10)
- **Decisão:** todo 401 conta no limite por IP; prefixo inexistente compara com um hash fictício.
- **Motivo:** o tempo de resposta não revela se o prefixo existe. Descartado: responder logo quando o prefixo não existe.

### ADR-012 — Pedido pela API sem ativação WABA (atende: RF13)
- **Decisão:** o corpo é estrito (`nivel`); o adaptador envia `aceiteVendaConcluida: true` e `ativacaoWaba: null`; `pedidos.chave_api_id` ganha FK para `chaves_api` com `ON DELETE SET NULL`.
- **Motivo:** ativação pela API está fora do escopo; o aceite é do contrato do integrador. Descartado: aceitar `ativacaoWaba` e ignorar.

### ADR-013 — Entregas: origem, reenvio e webhook inativo (atende: RF20, RF23, RF25)
- **Decisão:** `eventoOrigem` deduplica (`webhook.teste:<eventoId>` no teste); `criadoEm` do evento é quando ocorreu; reenvio de entrega pendente responde `WEBHOOK_ENTREGA_EM_ANDAMENTO` (409); a numeração das tentativas continua entre reenvios; webhook inativo leva a entrega a `FALHOU` sem enviar e sem contar falha.
- **Motivo:** histórico contínuo e nenhuma desativação por culpa do próprio Admin. Descartado: reiniciar a numeração a cada reenvio.

### ADR-014 — Limites por bloqueio da organização e último uso condicional (atende: RF04, RF11, RF19)
- **Decisão:** os limites de 20 chaves e 10 webhooks bloqueiam a linha da organização; o último uso é um `UPDATE` condicional, no máximo uma vez por minuto.
- **Motivo:** sem corrida no limite e sem escrita a cada requisição. Descartado: contar sem lock (passaria do limite).

### ADR-015 — Segredo do webhook e assinatura (atende: RF17, RF21)
- **Decisão:** segredo cifrado com o contexto `webhook-segredo:<id>`; a chave do HMAC é o texto completo `whsec_...`; auditoria e logs guardam só o host da URL; `hashSegredo` e `x-wabazsms-assinatura` entram na lista de campos redigidos.
- **Motivo:** o integrador usa o segredo como recebeu. Descartado: usar só a parte depois de `whsec_`.

### ADR-016 — Desativação notificada uma vez; concorrência na inicialização (atende: RF24)
- **Decisão:** a chave de deduplicação da notificação inclui a data da desativação; a concorrência do worker vem de `WEBHOOKS_CONCORRENCIA` na subida.
- **Motivo:** sem aviso repetido para a mesma desativação. Descartado: concorrência fixa no código.

### ADR-017 — OpenAPI com complementos (atende: RF29)
- **Decisão:** esquema de segurança renomeado para `chaveApi` (o antigo `bearer` não era usado); complementos do documento aplicados na subida e no `openapi:exportar`; `EventoWebhook` montado à mão (OpenAPI 3.0 não tem `webhooks`); decorator `RespostasErro`; `EntregaWebhookDetalhe.historicoTentativas` (`tentativas` já é a contagem); sem organização ativa nas rotas de gestão responde `ACESSO_SEM_ORGANIZACAO_ATIVA`. Migração `20261207210000_integracoes` gerada sem banco, com 20 `CHECK`s à mão; integração escrita e não executada (Docker parado).
- **Motivo:** documento único para app e exportação. Descartado: manter o evento só em texto na descrição.

## Riscos e trade-offs

- Barramento em processo da 001 perde evento em queda do processo → raro; o integrador
  reconcilia por `GET /v1/publica/pedidos`; revisar se a 001 ganhar outbox.
- Admin criador sai e a integração para (ADR-003) → mensagem clara no app ao remover
  membro (fora desta spec) e documentação.
- Código recebido trafega no webhook → só por HTTPS em produção, assinado; nunca em log.
- Integrador lento segura worker até 10 s → concorrência do worker configurável
  (`WEBHOOKS_CONCORRENCIA`, padrão 10).

## Critérios de aceitação

- [ ] (RF01) Criar chave devolve `chave` que casa com o formato; no banco existem só
      `prefixo` e `hash_segredo` (o segredo não aparece em nenhuma coluna) e a auditoria
      `integracoes.chave_criada` existe.
- [ ] (RF02) A listagem não contém `chave`, segredo nem hash.
- [ ] (RF03) Depois de revogar, a mesma chave em `GET /v1/publica/carteira/saldo`
      responde 401 `API_CHAVE_INVALIDA`.
- [ ] (RF04) A 21ª chave ativa responde 422 `API_LIMITE_CHAVES`.
- [ ] (RF05, RF06) Chave válida lê o saldo da organização dona; segredo trocado num
      caractere, prefixo inexistente e formato errado respondem o mesmo 401.
- [ ] (RF07) Chave com `ipsPermitidos: ["203.0.113.0/24"]` chamada de `198.51.100.7`
      (proxy confiável simulado) responde 403 `API_IP_NAO_PERMITIDO`.
- [ ] (RF08) Chave só com `PEDIDOS_LER` em `POST /v1/publica/pedidos` responde 403
      `API_ESCOPO_INSUFICIENTE`.
- [ ] (RF09) Rebaixar o criador para Operador faz a chave responder 401.
- [ ] (RF10) A 121ª requisição no mesmo minuto com a mesma chave responde 429 com
      `Retry-After`; 31 autenticações falhas do mesmo IP respondem 429.
- [ ] (RF11) Duas requisições no mesmo minuto atualizam `ultimo_uso_em` uma vez.
- [ ] (RF12) `POST /v1/publica/pedidos` só com cookie de sessão responde 401
      `API_CHAVE_AUSENTE`; `GET /v1/pedidos` com Bearer e sem cookie responde 401 da 002.
- [ ] (RF13, RF15) Com o provedor simulado, `POST /v1/publica/pedidos` com
      `Idempotency-Key` cria o pedido e reserva o saldo; a mesma chave devolve a mesma
      resposta com `Idempotent-Replayed: true`; sem a chave, 400
      `IDEMPOTENCIA_CHAVE_AUSENTE` (integração).
- [ ] (RF14) Listagem pública devolve só pedidos da organização da chave; pedido de outra
      organização responde 404.
- [ ] (RF16) A auditoria do pedido criado pela API tem `ator_tipo = CHAVE_API` e o id da
      chave.
- [ ] (RF17, RF18) Cadastro com `http://` (produção), `https://user:pw@x.com`,
      `https://127.0.0.1`, `https://[::1]` e `https://localhost` responde 400
      `WEBHOOK_URL_NAO_PERMITIDA`; com URL válida devolve `segredo` uma vez e o banco
      guarda só o segredo cifrado.
- [ ] (RF19) O 11º webhook responde `WEBHOOK_LIMITE`; rotacionar devolve segredo novo e o
      antigo deixa de validar as próximas entregas.
- [ ] (RF20) Um `pedido.codigo_recebido` com dois webhooks inscritos e um não inscrito cria
      duas entregas com o mesmo `evento_id`; o mesmo evento publicado de novo não cria
      outras.
- [ ] (RF21) O receptor de teste recebe os cinco cabeçalhos e a assinatura recalculada com
      o segredo confere com `X-WabazSMS-Assinatura`.
- [ ] (RF22) Resposta 302 do receptor conta como falha e o redirecionamento não é seguido;
      cada tentativa grava status e duração.
- [ ] (RF23) Receptor que responde 500 recebe 8 tentativas (com atraso reduzido no teste) e
      a entrega termina `FALHOU`.
- [ ] (RF24) Dez entregas `FALHOU` seguidas desativam o webhook, criam notificação para os
      Admins e o evento seguinte não cria entrega para ele.
- [ ] (RF25) Reenviar uma entrega `FALHOU` faz o receptor receber o mesmo
      `X-WabazSMS-Evento-Id` e o mesmo corpo.
- [ ] (RF26) `POST .../testar` entrega `webhook.teste` ao receptor.
- [ ] (RF27) Com `WEBHOOKS_PERMITIR_REDE_PRIVADA=false`, um host que resolve para
      `127.0.0.1` não recebe conexão e a tentativa grava "destino não permitido".
- [ ] (RF28) O corpo de `pedido.numero_obtido` não contém `codigoRecebido`, nome de
      provedor nem custo; nenhum log capturado contém o código.
- [ ] (RF29) `openapi.json` exportado contém as rotas `/v1/publica/*` com
      `security: [{ chaveApi: [] }]`, o esquema `EventoWebhook` e a descrição da
      verificação da assinatura.

## Plano de implementação

1. Variáveis `API_*` e `WEBHOOKS_*` no esquema Zod (com a trava de produção) e no
   `.env.example`.
2. `prisma/schema/integracoes.prisma` (quatro tabelas, enums) e migração local.
3. Domínio: `ChaveApi`, `EscopoChaveApi`, `ListaIps`, `UrlWebhook`, `WebhookSaida`,
   `EntregaWebhook`, erros; testes (100% nos pontos do RNF07).
4. Repositórios Prisma; testes de integração.
5. Gestão de chaves (casos de uso, controlador, auditoria, OpenAPI); testes.
6. `GuardaChaveApi`, decorators `@AutenticacaoChaveApi()` e `@EscoposChaveApi()`,
   integração com a guarda de sessão da 002 e o limitador; testes.
7. Controladores `/v1/publica` ligados aos casos de uso da 006 e da 004, com
   `@Idempotente()`; testes de integração com o provedor simulado.
8. Gestão de webhooks (cadastro, alteração, rotação, remoção, teste); testes.
9. `ClienteHttpWebhookNode` com validação de destino e assinador; testes com servidor
   `node:http` local.
10. Ouvintes dos cinco eventos, `RegistrarEventoParaWebhooks`, fila `webhooks-entrega`,
    retentativa, desativação, reenvio e limpeza; testes com Redis real.
11. OpenAPI: esquema de segurança, tag, esquemas dos eventos, descrição da verificação;
    `pnpm openapi:exportar`; `pnpm check` e `pnpm test:integration`.

## Skills relacionadas

- `.agents/skills/api-publica-webhooks/` — chaves, escopos, idempotência, webhooks.
- `.agents/skills/seguranca/` — hash, tempo constante, IP real, SSRF, isolamento.
- `.agents/skills/filas-tarefas/` — fila de entrega, `jobId`, backoff, limpeza.
- `.agents/skills/carteira-financeiro/` — idempotência das rotas que movimentam dinheiro.
- `.agents/skills/arquitetura/`, `.agents/skills/database/`, `.agents/skills/logs-erros/`,
  `.agents/skills/convencoes/`.
- `.agents/skills/tecnologias/nestjs/`, `tecnologias/prisma/`, `tecnologias/bullmq/`,
  `tecnologias/redis/`, `tecnologias/jest/`, `tecnologias/testcontainers/`.

## Checklist de autorrevisão da spec

- [x] Nenhum marcador de clarificação pendente.
- [x] Todo RF é observável, testável e usa um padrão EARS.
- [x] Todo RF rastreia a uma história de usuário; todo critério rastreia a um RF.
- [x] "Fora do escopo" está preenchido.
- [x] RNF são mensuráveis (sem termos vagos).
- [x] Critérios de aceitação são verificáveis.
- [x] Toda ADR tem motivo e alternativas descartadas.
- [x] A spec não contém código de produção (descreve o quê/porquê, não o como).
- [x] Sem complexidade não justificada (sem "pode vir a precisar").
