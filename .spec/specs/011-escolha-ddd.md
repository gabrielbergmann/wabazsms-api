# Spec 011 — Escolha de DDD na compra de número

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes do
> código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`) e altera o escopo das specs 005, 006 e 009, que deixaram a escolha de DDD
> de fora. Escrita sem rodada de perguntas, por ordem do Gabriel (09/12/2026): o que é
> decisão de produto ficou marcado `[NECESSITA CLARIFICAÇÃO]` e listado em "Perguntas em
> aberto"; nada foi decidido no lugar dele. A spec só sai de `Rascunho` depois das
> respostas. Respostas do Gabriel em 09/12/2026, já aplicadas abaixo: P1 (adicional fixo
> por nível), P2 (confirmado: o nível aceita DDD quando tem adicional), P3 (pedido com DDD
> tem uma tentativa só), P4 (sem número no DDD, só cancelar e devolver), P5 (os 67 DDDs) e
> P6 (não investigar ChipSMS nem OnlineSim). P7 fica com o Gabriel, que confirma com o sms24h
> antes de ligar em produção.

| Campo | Valor |
|-------|-------|
| ID | 011 |
| Slug | `escolha-ddd` |
| Status | Rascunho |
| Criada em | 2026-12-09 |
| Atualizada em | 2026-12-09 |
| Responsável | Gabriel |

## Objetivo

Permitir que o cliente, ao comprar um número de WhatsApp do Brasil, escolha opcionalmente o
DDD (código de área) do número, pelo app e pela API pública, pagando o preço do nível com
DDD, sabendo antes que a disponibilidade só se confirma na compra e com o valor devolvido
inteiro quando não houver número daquele DDD (RF-PED-01, RF-PED-02, RF-PED-05, RF-API).

## Contexto

Hoje o pedido (spec 006) compra "qualquer número do Brasil": a 006 e a 005 deixaram "Escolha
de DDD ou operadora" fora do escopo, e o app (spec 003 do app) tirou o seletor de DDD do
protótipo. O Gabriel pediu a funcionalidade em 09/12/2026.

Investigação dos provedores (documentação pública lida em 09/12/2026; nenhuma API chamada):

| Provedor | Aceita DDD na compra? | Como | Custo | Sem número do DDD |
|---|---|---|---|---|
| sms24h | Sim | `getNumber` com `ddd=<2 dígitos>` (ex.: `ddd=21`), um DDD por chamada | +30% sobre o preço do serviço (R$ 5,00 → R$ 6,50 no WhatsApp em 02/12/2026) | `NO_NUMBERS` (a doc não fala em troca automática de DDD) |
| SVN (SMS-Verification-Number) | Não | Só `operator` (operadora), `country` e `maxPrice` | — | — |
| ChipSMS | Não para chip | `POST /compras` de chip aceita só `servico`, `pais`, `servidor`, `chipPremium`; `GET /fixo/ddd` existe só para número fixo (aluguel, fora do escopo); a doc não diz o que é "servidor" | — | — |
| OnlineSim | Não (só filtro negativo) | `getNum` aceita `reject` = prefixos a **excluir**, com código do país (ex.: `5511,5512`); não há filtro "só este prefixo" | não documentado | `NO_NUMBER` (a doc não liga ao `reject`) |

Consequências para o desenho:

- **Só o sms24h atende pedido com DDD hoje.** Os outros ficam fora do roteamento quando o
  pedido tem DDD.
- **Nenhum provedor informa estoque por DDD.** `getPrices` e `getNumbersStatus` do sms24h
  não aceitam `ddd`; a quantidade em cache é do serviço inteiro. A falta de número daquele
  DDD só aparece na compra (`NO_NUMBERS`), depois da reserva.
- **`NO_NUMBERS` hoje conta como falha do provedor** (`Provedor.registrarFalha` soma
  `falhasSeguidas` para `SEM_NUMERO`; 5 seguidas retiram o provedor por 15 min, RF-ROT-09).
  Falta de número num DDD escasso tiraria o sms24h do roteamento de todos os pedidos.
- **Silver e Gold com DDD têm um único provedor possível.** A 005 não repete no mesmo pedido
  um provedor já usado com número; com DDD, a segunda tentativa não teria candidato.
- **O Gold com DDD perde o premium da ChipSMS** e vira "o sms24h", já que é o único candidato.

## Escopo

**Dentro do escopo**
- Campo opcional `ddd` na criação do pedido (rota interna `POST /v1/pedidos` e pública
  `POST /v1/publica/pedidos`), validado contra a lista dos 67 DDDs do Brasil.
- Capacidade "aceita DDD" e "adicional de custo do DDD" por provedor, vinda da configuração
  do adaptador; o sms24h passa a enviar `ddd` na compra quando o pedido tiver DDD.
- Roteamento: pedido com DDD só considera provedores que aceitam DDD, com o custo do DDD
  incluído na regra de nunca vender abaixo do custo.
- Adicional de DDD fixo por nível, em centavos, definido pelo Super Admin (P1); preço com
  DDD = preço do nível + adicional, exposto em `GET /v1/precos` e `GET /v1/publica/precos`.
- Casos de uso para definir e remover o adicional, com as rotas no painel da plataforma
  (extensão de `/v1/plataforma/precos-niveis` da spec 010).
- Pedido sem número do DDD: cancelado com motivo próprio e reserva liberada inteira, sem
  contar como falha do provedor.
- Conferência do DDD do número entregue.
- `ddd` no pedido (detalhe, resumo, consulta interna, eventos de domínio e webhooks de
  saída da 009).

**Fora do escopo**
- Escolha de operadora (`operator`) e de cidade ou estado.
- Lista de DDDs com disponibilidade em tempo real (nenhum provedor informa; ver Contexto).
- Usar o `reject` da OnlineSim para simular filtro de DDD, e consultar a ChipSMS sobre DDD
  em chip (P6: não).
- Número fixo da ChipSMS (`GET /fixo/ddd`, aluguel mensal).
- Filtro por DDD na listagem de pedidos e no painel da plataforma (spec 010); do painel,
  só entra a definição do adicional.
- Telas do app (spec 009 do app, que depende desta).
- Troca automática para "qualquer DDD" quando faltar número no DDD escolhido (decisão P4:
  só cancelar e devolver).

## Histórias de usuário

- **HU01** — Como Admin ou Operador, quero escolher o DDD do número ao comprar, para ter um
  número da região que o meu cliente ou a minha operação exige.
- **HU02** — Como Admin ou Operador, quero ver o preço com DDD antes de confirmar, para saber
  quanto vou pagar a mais.
- **HU03** — Como cliente, quero receber o valor de volta inteiro quando não houver número do
  DDD escolhido, e saber que foi por causa do DDD, para tentar outro DDD ou comprar sem DDD.
- **HU04** — Como integrador da API pública, quero passar o DDD no pedido, para automatizar
  a mesma escolha.
- **HU05** — Como Super Admin, quero que a falta de número num DDD não tire o provedor do
  roteamento, para os pedidos sem DDD continuarem atendidos.
- **HU06** — Como Super Admin, quero definir por nível quanto o cliente paga a mais pelo DDD,
  para cobrir o custo maior do provedor e decidir quais níveis oferecem DDD.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin, Operador | Escolhem o DDD no app (spec 009 do app). |
| Integrador (API pública, 009) | Envia `ddd` em `POST /v1/publica/pedidos`. |
| Super Admin | Define e remove o adicional de DDD de cada nível e acompanha os provedores. |
| Módulo `provedores` (005) | Filtra candidatos que aceitam DDD, compra com DDD, confere o número. |
| Módulo `pedidos` (006) | Recebe, valida, guarda e expõe o DDD; preço e cancelamento. |
| sms24h | Único provedor que aceita DDD hoje. |

## Requisitos Funcionais (EARS)

Entrada e validação

- **RF01** (HU01, HU04) — O sistema DEVE aceitar em `POST /v1/pedidos` e
  `POST /v1/publica/pedidos` o campo opcional `ddd` (texto com 2 dígitos) e tratar a
  ausência ou `null` como "qualquer DDD", com o comportamento atual da 006. _(ubíquo)_
- **RF02** (HU01) — SE o `ddd` não estiver na lista dos 67 DDDs do Brasil, ENTÃO o sistema
  DEVE responder 400 `PEDIDO_DDD_INVALIDO` sem reservar. (ADR-001) _(indesejado)_
- **RF03** (HU01, HU06) — SE o nível pedido não tiver adicional de DDD definido, ENTÃO o
  sistema DEVE responder 422 `PEDIDO_DDD_NAO_PERMITIDO` sem reservar: o nível só aceita DDD
  quando o Super Admin define o adicional dele (mesma lógica do DP-01 para o preço).
  (ADR-006) _(indesejado)_

Preço

- **RF04** (HU02) — O sistema DEVE informar em `GET /v1/precos` e `GET /v1/publica/precos`,
  por nível, se o DDD é permitido e o preço em centavos do pedido com DDD, além da lista de
  DDDs aceitos. [RF-PED-02] _(ubíquo)_
- **RF05** (HU02) — QUANDO um pedido com DDD for criado, o sistema DEVE reservar e congelar no
  pedido o preço com DDD = preço do nível + adicional de DDD do nível, e guardar no pedido o
  adicional cobrado. [P1] (ADR-006) _(evento)_
- **RF05a** (HU06) — QUANDO o Super Admin definir o adicional de DDD de um nível (0 a 100 000
  centavos) ou removê-lo, o sistema DEVE gravar, auditar `pedidos.adicional_ddd_definido`
  (nível, valor anterior e novo) e aplicar só a pedidos novos; valor fora da faixa DEVE dar
  400 `PEDIDO_ADICIONAL_DDD_INVALIDO`. (ADR-006) _(evento/indesejado)_

Roteamento e compra

- **RF06** (HU01) — ENQUANTO o pedido tiver DDD, o roteador DEVE considerar só os provedores
  cuja capacidade diz que aceitam DDD; os demais ficam fora daquele pedido. (ADR-002)
  _(estado)_
- **RF07** (HU01) — O roteador DEVE usar, para pedido com DDD, o custo do candidato acrescido
  do adicional de DDD do provedor (arredondado para cima ao centavo) e NÃO DEVE escolher
  candidato cujo custo com DDD supere o preço de venda com DDD (ADR-004 da 005). (ADR-003)
  _(ubíquo)_
- **RF08** (HU01) — QUANDO comprar o número de um pedido com DDD, o adaptador DEVE enviar o
  DDD ao provedor no parâmetro próprio dele (sms24h: `ddd`) e o sistema DEVE gravar na
  tentativa o DDD pedido; QUANDO o pedido não tiver DDD, NÃO DEVE enviar o parâmetro.
  _(evento)_
- **RF09** (HU03) — SE nenhum provedor ativo, fora da retirada e disponível no cache aceitar
  DDD (ou nenhum couber no preço), ENTÃO o sistema DEVE responder 503
  `PEDIDO_SEM_NUMERO_NO_DDD` antes de reservar, sem criar pedido (como o RF04 da 006).
  _(indesejado)_
- **RF10** (HU03) — SE a compra com DDD for recusada por falta de número (`SEM_NUMERO`) em
  todos os candidatos, ENTÃO o sistema DEVE marcar o pedido `CANCELADO` com motivo
  `SEM_NUMERO_NO_DDD`, liberar a reserva integralmente e responder `201` com esse pedido
  (como o RF08 e a ADR-003 da 006). O sistema NÃO DEVE tentar comprar número de outro DDD
  nem sem DDD. [P4] _(indesejado)_
- **RF11** (HU05) — SE a compra de um pedido com DDD for recusada com `SEM_NUMERO`, ENTÃO o
  sistema NÃO DEVE somar a falha às falhas seguidas do provedor nem retirá-lo do roteamento;
  as demais categorias (sem saldo, credencial, indisponível, tempo esgotado) seguem a regra
  atual (RF-ROT-09, DP-22). (ADR-004) _(indesejado)_
- **RF12** (HU01) — SE o provedor entregar um número cujo DDD (os 2 dígitos depois do `+55`)
  for diferente do pedido, ENTÃO o sistema DEVE cancelar a tentativa no provedor (pelo fluxo
  de cancelamento da 005, inclusive o pendente), registrar log `warn` e tratar a compra como
  recusada, sem entregar o número ao cliente. (ADR-005) _(indesejado)_
- **RF13** (HU01) — O sistema DEVE criar todo pedido com DDD, em qualquer nível, com uma
  tentativa só (`tentativasMaximas: 1`): sem troca de provedor nem novo número, e a tentativa
  vai até `min(fim da janela, prazo máximo do provedor)` (RF13 da 006 com uma tentativa); no
  fim sem código, o pedido expira com liberação integral (RF16 da 006). [P3] (ADR-007)
  _(ubíquo)_

Consulta e saída

- **RF14** (HU01, HU04) — O sistema DEVE expor `ddd` (`"21"` ou `null`) em `PedidoDetalhe`,
  `PedidoResumo`, na rota pública, em `ConsultarPedidoInterno`, nos eventos de domínio
  `pedido.*` que já levam dados do pedido e no corpo dos webhooks de saída da 009, sem nome
  nem custo do provedor. _(ubíquo)_
- **RF15** (HU03) — QUANDO o pedido for cancelado com `SEM_NUMERO_NO_DDD`, a linha do tempo
  DEVE descrever "Nenhum número disponível com DDD {ddd}. O valor voltou para o seu saldo." e
  o evento `pedido.cancelado` DEVE levar esse motivo. _(evento)_

## Requisitos Não-Funcionais

- **RNF01** — A decisão do roteador continua só com o cache (RF06 da 005): nenhuma chamada
  ao provedor para descobrir disponibilidade por DDD; P95 da decisão ≤ 20 ms (RNF01 da 005).
- **RNF02** — `POST /v1/pedidos` com DDD no provedor Simulado: P95 ≤ 1 s; com servidores
  falsos respondendo em 2 s, P95 ≤ 10 s (mesmo orçamento da 006).
- **RNF03** — O parâmetro de DDD nunca chega a provedor que não o aceita (teste do adaptador
  com cliente HTTP falso para os quatro provedores).
- **RNF04** — Nome, custo e referência do provedor continuam fora de resposta, evento e
  webhook (RNF05 da 006), também nos campos novos.
- **RNF05** — Cobertura ≥ 80%; 100% na validação do DDD, no custo com adicional e na regra de
  falha que não retira o provedor.
- **RNF06** — Testes só com provedor Simulado e adaptadores falsos; nenhuma chamada real a
  provedor (constituição, seção 4).

## Design técnico

### Domínio

- `Ddd` (valor) em `compartilhado/dominio/` ou `pedidos/dominio/`: 2 dígitos, pertence à
  lista fixa dos 67 DDDs (ADR-001); extrai o DDD de um número E.164 brasileiro.
- `CapacidadesProvedor` (porta da 005) ganha `aceitaDdd: boolean` e
  `adicionalDddPercentual: number | null`; sms24h `true` e `30`; SVN, ChipSMS, OnlineSim e
  Simulado `false` e `null` (o Simulado pode aceitar DDD em configuração local para testes).
- `CompraNumero` ganha `ddd: string | null`.
- `CandidatoRoteamento` ganha o custo com DDD (calculado na leitura do cache) e
  `aceitaDdd`; as estratégias recebem a exigência de DDD e filtram antes de ordenar.
- `Pedido` ganha `ddd` e o motivo de cancelamento `SEM_NUMERO_NO_DDD`.

### Fluxo de criação (muda o fluxo 1 da 006)

1. Valida `ddd` (RF02) e se o nível aceita DDD (RF03).
2. Preço com DDD do nível (RF05) → `ConsultarDisponibilidadeNiveis` com a exigência de DDD
   (sem candidato → 503, RF09).
3. Transação 1 igual à 006, gravando `ddd` e o preço com DDD.
4. `SolicitarNumero({ ..., ddd })`: o `LeitorCandidatos` filtra por `aceitaDdd` (RF06), a
   estratégia aplica o custo com DDD (RF07), o adaptador envia `ddd` (RF08). Recusa
   `SEM_NUMERO` com DDD chama `RegistrarFalhaProvedor` sem contar falha (RF11). Número com
   DDD errado → cancelamento e recusa (RF12).
5. Transação 2: sucesso igual à 006; todas as recusas `SEM_NUMERO` com DDD → `CANCELADO`
   `SEM_NUMERO_NO_DDD` + `LiberarReserva` (RF10).

### Contratos (API / dados)

`POST /v1/pedidos` — corpo `{ nivel, aceiteVendaConcluida: true, ativacaoWaba?, ddd? }`.
`POST /v1/publica/pedidos` — corpo `{ nivel, ddd? }` (muda a ADR do corpo estrito da 009).

`Precos` (acréscimos; valores ilustrativos):

```json
{
  "itens": [
    { "nivel": "BRONZE", "precoCentavos": 900, "disponivel": true, "tentativasMaximas": 1, "janelaMinutos": 20,
      "ddd": { "permitido": true, "adicionalCentavos": 300, "precoCentavos": 1200, "tentativasMaximas": 1, "disponivel": true } }
  ],
  "dddsAceitos": ["11", "12", "13", "14", "15", "16", "17", "18", "19", "21", "..."],
  "avisoVendaConcluida": "..."
}
```

`ddd.permitido` = o nível tem preço e adicional definidos; sem adicional, `permitido: false`
e `adicionalCentavos`/`precoCentavos` nulos. `ddd.precoCentavos` = `precoCentavos` +
`adicionalCentavos`. `ddd.tentativasMaximas` é sempre 1 (RF13). `ddd.disponivel` = há candidato que aceita DDD e cabe no preço com DDD
(não garante número naquele DDD; ver Contexto). A rota pública expõe `nivel`, `precoCentavos`, `disponivel`,
`ddd` e `dddsAceitos`.

`PedidoDetalhe` e `PedidoResumo` ganham `"ddd": "21" | null`; `PedidoDetalhe` ganha
`adicionalDddCentavos` (0 sem DDD; `precoCentavos` continua sendo o total reservado);
`motivoCancelamento` ganha `SEM_NUMERO_NO_DDD`. Eventos `pedido.numero_obtido` e `pedido.cancelado` ganham `ddd`.

Painel da plataforma (extensão das rotas de preço da 010, mesmo acesso de escrita `E`):

| Método e rota | Corpo | Resposta |
|---|---|---|
| `GET /v1/plataforma/precos-niveis` | — | cada item ganha `adicionalDddCentavos \| null` |
| `PUT /v1/plataforma/precos-niveis/{nivel}/adicional-ddd` | `{ adicionalDddCentavos }` (0 a 100 000) | 200 item |
| `DELETE /v1/plataforma/precos-niveis/{nivel}/adicional-ddd` | — | 204 (nível deixa de aceitar DDD) |

Erros novos:

| `codigo` | HTTP | Quando |
|---|---|---|
| `PEDIDO_DDD_INVALIDO` | 400 | RF02 |
| `PEDIDO_DDD_NAO_PERMITIDO` | 422 | RF03 |
| `PEDIDO_SEM_NUMERO_NO_DDD` | 503 | RF09 |
| `PEDIDO_ADICIONAL_DDD_INVALIDO` | 400 | RF05a |

Modelo de dados (migração nova, sem alterar migração aplicada):

| Tabela | Mudança |
|---|---|
| `pedidos` | `ddd` char(2) null; `adicional_ddd_centavos` bigint default 0; valor `SEM_NUMERO_NO_DDD` no enum do motivo de cancelamento |
| `tentativas` | `ddd_solicitado` char(2) null |
| `precos_niveis` | `adicional_ddd_centavos` bigint null, `CHECK adicional_ddd_centavos BETWEEN 0 AND 100000` |

Seed local: nenhum adicional (DDD desligado); os testes definem o adicional que usam.

### Integrações externas

Só o sms24h muda: `getNumber` passa a levar `ddd=<DDD>` quando o pedido tiver DDD
(documentação: <https://sms24h.org/api>, seção "getNumber ddd"). Sem novos endpoints, sem
nova credencial. Antes de ligar em produção, confirmar com o sms24h se o adicional de 30% já
vem no valor debitado e se `NO_NUMBERS` com `ddd` não debita nada (P7).

## Dependências

- Specs 005 (porta, capacidades, leitor de candidatos, estratégias, falhas), 006 (criação,
  preço, cancelamento, contrato) e 009 (rota e webhooks públicos).
- Spec 010 (rotas de preço do painel, estendidas com o adicional) e spec 008 do app (tela de
  preços, coberta pela spec 009 do app).
- Consumidor: spec 009 do app (`wabazsms-app/.spec/specs/009-escolha-ddd.md`).
- Nenhuma biblioteca nova.

## Decisões técnicas (ADRs)

### ADR-001 — DDD como texto de 2 dígitos validado contra a lista fixa dos 67 DDDs (atende: RF01, RF02)
- **Contexto:** o sms24h aceita qualquer valor em `ddd`; mandar DDD inexistente gastaria uma
  chamada e devolveria `NO_NUMBERS`.
- **Decisão:** lista fixa no domínio (11–19, 21, 22, 24, 27, 28, 31–35, 37, 38, 41–49, 51,
  53–55, 61–69, 71, 73–75, 77, 79, 81–89, 91–99), em texto `"21"`.
- **Motivo:** erro claro na entrada, sem chamada ao provedor. Descartado: inteiro (mistura
  com número de telefone, que é texto em toda a API); lista configurável pelo Super Admin
  (P5 respondida: os 67 DDDs, sem lista própria).

### ADR-002 — Provedor sem DDD fica fora do pedido com DDD (atende: RF06)
- **Contexto:** só o sms24h aceita DDD; os outros entregariam número de qualquer região.
- **Decisão:** a capacidade `aceitaDdd` filtra os candidatos antes da estratégia.
- **Motivo:** o cliente pagou pelo DDD. Descartado: comprar em outro provedor e conferir o
  DDD depois (sorteio caro, cancelamentos com tempo mínimo e risco de estorno não garantido
  na OnlineSim).
- **Consequências:** pedido com DDD depende de um provedor só; se o sms24h sair do
  roteamento, nenhum pedido com DDD é aceito (RF09).

### ADR-007 — Pedido com DDD tem uma tentativa só (atende: RF13)
- **Contexto:** P3 respondida: uma tentativa só. Com DDD só o sms24h atende, e a 005 não
  repete no pedido um provedor já usado com número.
- **Decisão:** `tentativas_maximas = 1` em todo pedido com DDD, qualquer que seja o nível;
  Silver e Gold com DDD diferem do Bronze só no preço e no adicional configurado.
- **Motivo:** não prometer troca que não existe e não mexer na regra da 005 de não repetir
  provedor. Descartado: permitir a troca no mesmo provedor (P3 escolheu uma tentativa).
- **Consequências:** o Super Admin decide, pelo adicional (ADR-006), se vale oferecer DDD no
  Silver e no Gold, já que lá o cliente perde a troca.

### ADR-003 — Custo com DDD calculado pelo adicional da capacidade (atende: RF07)
- **Contexto:** o cache guarda o custo sem DDD (`getPrices` não aceita `ddd`).
- **Decisão:** custo com DDD = custo do cache × (100 + adicional) ÷ 100, arredondado para
  cima ao centavo, na leitura dos candidatos.
- **Motivo:** sem nova chamada ao provedor (RNF01) e respeitando a ADR-004 da 005 (nunca
  vender abaixo do custo). Descartado: cache separado por DDD (não há endpoint que informe).
- **Consequências:** se o sms24h mudar o percentual, muda a configuração.

### ADR-004 — Falta de número com DDD não conta como falha do provedor (atende: RF11)
- **Contexto:** `NO_NUMBERS` soma falhas seguidas e, em 5, retira o provedor por 15 min.
- **Decisão:** recusa `SEM_NUMERO` de compra com DDD não conta; outras categorias contam.
- **Motivo:** escassez num DDD não é defeito do provedor e não deve derrubar os pedidos sem
  DDD. Descartado: contador separado por DDD (sem requisito).

### ADR-005 — Conferir o DDD do número entregue (atende: RF12)
- **Contexto:** a documentação do sms24h não promete que o número terá o DDD pedido.
- **Decisão:** comparar o DDD do E.164 devolvido com o pedido; diferente → cancelar no
  provedor e tratar como recusa.
- **Motivo:** o cliente não recebe nem paga número de outra região. Descartado: confiar no
  provedor sem conferir.

### ADR-006 — Adicional fixo por nível; nível sem adicional não aceita DDD (atende: RF03, RF05, RF05a)
- **Contexto:** P1 respondida: adicional fixo por nível, definido pelo Super Admin.
- **Decisão:** coluna `adicional_ddd_centavos` em `precos_niveis`, nula por padrão; nulo =
  nível sem DDD; 0 é aceito (DDD sem cobrar a mais); preço com DDD = preço do nível +
  adicional, congelado no pedido junto do adicional.
- **Motivo:** reaproveita a regra do DP-01 (sem preço, nível indisponível) e deixa a escolha
  dos níveis com DDD (P2) como configuração, sem regra fixa no código. Descartado: tabela
  própria de preços com DDD (sem requisito); percentual (P1 escolheu valor fixo).
- **Consequências:** se o adicional não cobrir o custo com DDD do sms24h, o RF07 deixa o DDD
  `disponivel: false` naquele nível.

## Riscos e trade-offs

- Pedido com DDD depende só do sms24h → `PEDIDO_SEM_NUMERO_NO_DDD` quando ele sair do
  roteamento; o app avisa e oferece comprar sem DDD.
- DDD escasso gera reserva e liberação seguidas (pedido criado e cancelado, sem troca para
  outro DDD, P4) → motivo próprio e métrica de pedidos `SEM_NUMERO_NO_DDD` por DDD no log,
  para o Gabriel acompanhar os DDDs que mais falham (os 67 continuam oferecidos, P5).
- O adicional de 30% pode mudar sem aviso → valor em configuração e conferência com o
  `activationCost`/débito real no saldo do provedor (P7).
- Silver e Gold com DDD perdem a troca de provedor (uma tentativa, P3) → `GET /v1/precos`
  mostra `ddd.tentativasMaximas: 1` e o app avisa antes da compra.

## Critérios de aceitação

- [ ] (RF01) `POST /v1/pedidos` sem `ddd` DEVE se comportar exatamente como na 006 (testes da
  006 passando sem mudança).
- [ ] (RF02) `ddd: "20"` DEVE dar 400 `PEDIDO_DDD_INVALIDO` sem lançamento na carteira.
- [ ] (RF03) Nível sem adicional de DDD DEVE dar 422 `PEDIDO_DDD_NAO_PERMITIDO`.
- [ ] (RF05) Bronze 900 com adicional 300 e `ddd: "21"` DEVE reservar 1200 e o pedido DEVE
  trazer `precoCentavos: 1200` e `adicionalDddCentavos: 300`; mudar o adicional depois NÃO
  DEVE mudar esse pedido.
- [ ] (RF05a) Adicional 100 001 DEVE dar 400 `PEDIDO_ADICIONAL_DDD_INVALIDO`; remover o
  adicional DEVE gerar auditoria e deixar `ddd.permitido: false` no nível.
- [ ] (RF04) `GET /v1/precos` DEVE trazer `ddd` por nível e os 67 `dddsAceitos`.
- [ ] (RF06) Com ofertas SVN 450 e sms24h 500 no cache, pedido Bronze com `ddd: "21"` DEVE
  comprar no sms24h; sem DDD, no SVN.
- [ ] (RF07) Com custo sms24h 500 e adicional 30%, o custo com DDD DEVE ser 650; preço com DDD
  600 DEVE deixar o nível com `ddd.disponivel: false`.
- [ ] (RF13) Pedido Gold com `ddd: "21"` DEVE nascer com `tentativasMaximas: 1`; no fim da
  janela sem código, DEVE expirar com liberação integral, sem nova compra no servidor falso.
- [ ] (RF08) O servidor falso do sms24h DEVE receber `ddd=21` no `getNumber` do pedido com DDD
  e nenhum `ddd` no pedido sem DDD.
- [ ] (RF09) Com o sms24h retirado, pedido com DDD DEVE dar 503 `PEDIDO_SEM_NUMERO_NO_DDD` sem
  reserva.
- [ ] (RF10) sms24h respondendo `NO_NUMBERS` a pedido com DDD DEVE resultar em `201` com
  `CANCELADO`/`SEM_NUMERO_NO_DDD`, saldo disponível igual ao de antes e nenhuma compra sem
  `ddd` no servidor falso.
- [ ] (RF11) Seis `NO_NUMBERS` seguidos em pedidos com DDD NÃO DEVEM retirar o sms24h; seis
  sem DDD DEVEM retirar (regra atual).
- [ ] (RF12) Número `+5511...` entregue para `ddd: "21"` DEVE gerar cancelamento no provedor e
  nenhum número no pedido.
- [ ] (RF14) `PedidoDetalhe`, rota pública e webhook DEVEM trazer `ddd`; o teste de contrato
  NÃO DEVE achar nome nem custo de provedor.
- [ ] (RF15) Linha do tempo do pedido cancelado por DDD DEVE trazer o texto do RF15.

## Plano de implementação

1. A implementação não espera a P7; ligar o DDD em produção (definir adicional em algum
   nível) só depois de o Gabriel confirmar a P7 com o sms24h.
2. Valor `Ddd` com a lista e testes.
3. Capacidades `aceitaDdd`/`adicionalDddPercentual` na configuração dos provedores; sms24h
   envia `ddd`; testes do adaptador com cliente HTTP falso.
4. Leitor de candidatos e estratégias com exigência de DDD e custo com adicional.
5. Regra de falha sem retirada (RF11) e conferência do DDD entregue (RF12).
6. Migração (`pedidos.ddd`, `pedidos.adicional_ddd_centavos`, `tentativas.ddd_solicitado`,
   `precos_niveis.adicional_ddd_centavos`, motivo novo) e casos de uso do adicional (RF05a)
   com as rotas do painel.
7. Casos de uso e contratos da 006 (criação, preços, detalhe, eventos) e da 009 (rota e
   webhooks públicos). O `openapi.json` e o OpenAPI público estão com alterações de outra
   sessão em 09/12/2026: só mexer neles depois de essas alterações entrarem.
8. Testes de integração (provedor Simulado com DDD) e `pnpm check`.

## Skills relacionadas

- `.agents/skills/provedores-roteamento/` — capacidades, adaptador sms-activate, roteador,
  falhas e retirada.
- `.agents/skills/carteira-financeiro/` — reserva e liberação do preço com DDD.
- `.agents/skills/arquitetura/` — onde fica o valor `Ddd` e as portas.
- `.agents/skills/logs-erros/` — erros `PEDIDO_DDD_*` e log do DDD divergente.
- `.agents/skills/database/` — migração nova, sem chamada externa em transação.

## Perguntas em aberto

- **P1 — Preço com DDD.** Respondida (09/12/2026): adicional fixo por nível, definido pelo
  Super Admin (RF05, RF05a, ADR-006).
- **P2 — Níveis com DDD.** Respondida (09/12/2026): confirmado, o nível aceita DDD quando o
  Super Admin define o adicional dele (RF03, ADR-006).
- **P3 — Troca no Silver e no Gold com DDD.** Respondida (09/12/2026): pedido com DDD tem uma
  tentativa só (RF13, ADR-007).
- **P4 — Sem número no DDD.** Respondida (09/12/2026): só cancelar e devolver inteiro
  (RF10).
- **P5 — Lista de DDDs.** Respondida (09/12/2026): os 67 DDDs (ADR-001).
- **P6 — OnlineSim e ChipSMS.** Respondida (09/12/2026): não. DDD fica só no sms24h.
- **P7 — Confirmação com o sms24h.** Pendente com o Gabriel, que confirma depois; não
  bloqueia a implementação, só a ativação em produção. Antes de produção: o débito com `ddd` é o preço + 30%?
  `NO_NUMBERS` com `ddd` não debita nada? O número entregue sempre tem o DDD pedido?

## Checklist de autorrevisão da spec

- [ ] Nenhum marcador `[NECESSITA CLARIFICAÇÃO]` pendente. (nenhum no texto; só a P7,
  que fica com o Gabriel e não bloqueia a implementação)
- [x] Todo RF é observável, testável e usa um padrão EARS.
- [x] Todo RF rastreia a uma história de usuário; todo critério rastreia a um RF.
- [x] "Fora do escopo" está preenchido.
- [x] RNF são mensuráveis (sem termos vagos).
- [x] Critérios de aceitação são verificáveis.
- [x] Toda ADR tem motivo e alternativas descartadas.
- [x] A spec não contém código de produção (descreve o quê/porquê, não o como).
- [x] Sem complexidade não justificada (sem "pode vir a precisar").
