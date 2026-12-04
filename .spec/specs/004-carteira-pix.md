# Spec 004 — Carteira, livro-caixa e recarga Pix

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`). Escrita sem rodada de perguntas, por ordem do Gabriel (02/12/2026):
> as lacunas foram decididas pela recomendação técnica e estão registradas como ADR.

| Campo | Valor |
|-------|-------|
| ID | 004 |
| Slug | `carteira-pix` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-03 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Dar a cada organização uma carteira pré-paga em reais, com saldo derivado de um
livro-caixa imutável, operações de reserva, captura, liberação, cobrança direta, estorno
e ajuste seguras contra corrida e repetição, e recarga por Pix pelo Mercado Pago com
crédito único e conferido na API, para que pedidos (006) e landings (008) cobrem com
segurança e o cliente acompanhe saldo e extrato (RF-CAR-01 a RF-CAR-09, RF-NOT-01 e
RF-NOT-02 de recarga, RF-API-06, RF-AUD-01 para dinheiro).

## Contexto

A spec 001 entrega `Dinheiro` (centavos `bigint`), `GerenciadorTransacao` reentrante com
`aposConfirmar`, `PublicadorEventos`, `PublicadorTempoReal`, `RegistradorAuditoria`,
`@Idempotente()` com a tabela `chaves_idempotencia`, `@LimitarRequisicoes('financeiro')`
(30/min por organização), a função `recusar_alteracao()` no banco, filas BullMQ e a regra
`adaptadorSemSimuladoEmProducao` para variáveis `*_ADAPTADOR`. A 002 entrega sessão,
`@ExigeContaVerificada()` e a fila `notificacoes-email`. A 003 entrega `@ExigePermissao()`
(`carteira:ler-saldo`, `carteira:recarregar`, `carteira:ler-extrato`,
`plataforma:financeiro`) e `CriarNotificacaoCasoDeUso`.

O guia `../wabazsms-docs/guias/integracoes/mercado-pago.md` define a Orders API (DP-15):
`POST /v1/orders` tipo `online`, `processing_mode: automatic`, valores em texto,
`external_reference` = id da recarga, `X-Idempotency-Key`, expiração do Pix no pagamento
(mínimo `PT30M`), pago = `processed` + `accredited`, webhook com `x-signature`
(`ts=...,v1=...`, manifesto `id:[data.id];request-id:[x-request-id];ts:[ts];`) e conferência
de `integration_data.application_id`. DP-16 exige Pix simulado no ambiente local.

Esta spec cria os módulos `carteira` (livro-caixa e casos de uso de dinheiro exportados)
e `pagamentos` (recarga Pix). As rotas do Super Admin para ajuste manual (RF-CAR-09) e
estorno (RF-ADM-03) ficam na spec 010; os casos de uso ficam aqui (ajuste) e na 006
(estorno de pedido, que usa `EstornarCapturaCasoDeUso` daqui).

## Escopo

**Dentro do escopo**
- Módulo `carteira`: tabelas `carteiras`, `lancamentos` (imutável), `termos_aceites`;
  casos de uso exportados de reserva, captura, liberação, cobrança direta, crédito,
  estorno, ajuste e consulta de saldo; extrato com filtros; exportação CSV; aceite dos
  Termos de Uso; evento SSE `carteira.atualizada`.
- Módulo `pagamentos`: tabela `recargas`; criação de recarga com cobrança Pix; porta
  `GatewayPixPorta` com os adaptadores `MercadoPagoAdaptador` (real, nunca chamado nos
  testes) e `PixSimuladoAdaptador`; webhook do Mercado Pago; conciliação por fila;
  varredura de recargas pendentes; simulação de pagamento local; e-mail e notificação de
  recarga confirmada; evento de domínio `carteira.recarga_confirmada`.
- Extensão compatível do Problem Details da 001 com o campo `faltaCentavos` no erro de
  saldo insuficiente (ADR-011).
- Seed local com saldo de teste para a "Organização Exemplo".

**Fora do escopo**
- Rotas do painel do Super Admin (ajuste manual, consulta de recargas de todas as
  organizações) e a tela de estorno (spec 010).
- Estorno de pedido como regra de negócio (spec 006 chama `EstornarCapturaCasoDeUso`).
- Preço de pedidos e de landings (specs 006 e 008).
- Devolução de dinheiro, saque ou expiração de saldo (proibidos pelo RF-CAR-07).
- Débito automático da carteira em devolução ou contestação do Pix (vai para análise
  manual, ADR-009).
- Cancelamento ativo de orders vencidas no Mercado Pago (o Pix expira sozinho no prazo
  da API).
- Webhook de saída `recarga confirmada` para integradores (spec 009, que ouve o evento
  de domínio daqui).
- Configuração do webhook no painel do Mercado Pago e credenciais de produção (tarefa do
  Gabriel; nenhum agente chama o Mercado Pago).

## Histórias de usuário

- **HU01** — Como Admin ou Financeiro, quero recarregar a carteira por Pix entre
  R$ 10,00 e R$ 2.000,00 e ver o QR Code e o Copia e Cola, para ter saldo para pedidos e
  landings.
- **HU02** — Como Admin ou Financeiro, quero que o pagamento seja creditado sozinho uma
  única vez e receber e-mail e aviso no app, para não precisar conferir manualmente.
- **HU03** — Como membro da organização, quero ver saldo disponível e reservado em tempo
  real, para saber se consigo comprar.
- **HU04** — Como Admin ou Financeiro, quero ver o extrato com filtros e exportá-lo em
  CSV, para conferir e prestar contas.
- **HU05** — Como cliente, quero ler e aceitar os Termos (saldo sem expiração e sem
  devolução) antes da primeira recarga, para saber as regras.
- **HU06** — Como módulo de pedidos ou de landings, quero reservar, capturar, liberar e
  cobrar com garantia de que o saldo nunca fica negativo nem é cobrado duas vezes.
- **HU07** — Como Super Admin, quero ajustar o saldo com motivo e estornar valores
  capturados, registrados na auditoria, para corrigir problemas.
- **HU08** — Como desenvolvedor, quero simular o pagamento do Pix no ambiente local, para
  testar o fluxo completo sem o Mercado Pago.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin, Financeiro | Recarregam, veem extrato, aceitam os Termos. |
| Operador | Vê o saldo. |
| Super Admin | Ajusta saldo e estorna (rotas na 010); recebe alerta de recarga em análise. |
| Módulos `pedidos`, `landings`, `administracao` | Usam os casos de uso de dinheiro. |
| Mercado Pago | Cria a order Pix, notifica e responde à consulta. |
| App (`wabazsms-app`) | Tela de carteira, recarga, extrato e botão "Simular pagamento" local. |

## Requisitos Funcionais (EARS)

Livro-caixa e saldo

- **RF01** (HU03, HU06) — O sistema DEVE manter uma carteira em BRL por organização,
  criada na primeira operação, cujo saldo disponível e reservado é derivado de lançamentos
  imutáveis dos tipos `CREDITO`, `RESERVA`, `CAPTURA`, `LIBERACAO`, `ESTORNO` e `AJUSTE`.
  [RF-CAR-01] (ADR-001, ADR-002) _(ubíquo)_
- **RF02** (HU06) — O sistema DEVE recusar `UPDATE` e `DELETE` em `lancamentos` no próprio
  banco e recusar lançamento que deixe saldo disponível ou reservado negativo.
  [RF-CAR-01] _(ubíquo)_
- **RF03** (HU06) — O sistema DEVE executar toda movimentação numa transação com a linha da
  carteira bloqueada (`SELECT ... FOR UPDATE`), lendo o saldo depois do bloqueio. (RNF-13
  do produto) _(ubíquo)_
- **RF04** (HU06) — O sistema DEVE aceitar no máximo um lançamento por combinação de tipo
  e referência (`tipo`, `referencia_tipo`, `referencia_id`). [RF-CAR-05] _(ubíquo)_

Operações para outros módulos

- **RF05** (HU06) — QUANDO um módulo pedir reserva de um valor para uma referência, o
  sistema DEVE criar `RESERVA` (disponível −, reservado +); SE o saldo disponível for
  menor, ENTÃO DEVE recusar com 422 `CARTEIRA_SALDO_INSUFICIENTE` e `faltaCentavos`.
  [RF-PED-03, RF-CAR-08] _(evento/indesejado)_
- **RF06** (HU06) — QUANDO um módulo pedir captura de uma referência com reserva aberta, o
  sistema DEVE criar `CAPTURA` do valor integral reservado (reservado −). [RF-PED-04]
  (ADR-003) _(evento)_
- **RF07** (HU06) — QUANDO um módulo pedir liberação de uma referência com reserva aberta,
  o sistema DEVE criar `LIBERACAO` do valor integral (reservado −, disponível +).
  [RF-PED-05, RF-PED-06] _(evento)_
- **RF08** (HU06) — SE a captura for pedida para reserva já liberada, ou a liberação para
  reserva já capturada, ENTÃO o sistema DEVE recusar com 409
  `CARTEIRA_RESERVA_JA_LIBERADA` ou `CARTEIRA_RESERVA_JA_CAPTURADA`; SE não houver reserva,
  ENTÃO 409 `CARTEIRA_RESERVA_INEXISTENTE`; a repetição da mesma operação já feita DEVE
  devolver o resultado anterior sem lançamento novo. _(indesejado)_
- **RF09** (HU06) — QUANDO um módulo pedir cobrança direta de um valor para uma
  referência, o sistema DEVE criar `RESERVA` e `CAPTURA` na mesma transação, com a mesma
  recusa por saldo insuficiente do RF05. [RF-LP-02] (ADR-004) _(evento)_
- **RF10** (HU07) — QUANDO o estorno de uma referência capturada for pedido com motivo, o
  sistema DEVE criar `ESTORNO` (disponível +) de valor até o capturado e registrar a
  auditoria `carteira.estorno`; SE o valor passar do capturado, ENTÃO 422
  `CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO`; SE já houver estorno, ENTÃO 409
  `CARTEIRA_ESTORNO_JA_REALIZADO`. [RF-ADM-03] (ADR-006) _(evento/indesejado)_
- **RF11** (HU07) — QUANDO o ajuste manual for pedido com valor diferente de zero (positivo
  ou negativo) e motivo de 5 a 500 caracteres, o sistema DEVE criar `AJUSTE` e registrar a
  auditoria `carteira.ajuste_manual` com valor, motivo e autor; SE o ajuste deixar o
  disponível negativo, ENTÃO 422 `CARTEIRA_AJUSTE_SALDO_NEGATIVO`. [RF-CAR-09] (ADR-005)
  _(evento/indesejado)_
- **RF12** (HU03) — QUANDO uma transação alterar o saldo de uma carteira, o sistema DEVE,
  depois do commit, publicar um único `carteira.atualizada` no canal da organização com o
  saldo final. _(evento)_

Consulta, extrato e CSV

- **RF13** (HU03) — O sistema DEVE informar saldo disponível, saldo reservado e a
  situação dos Termos (versão atual, URL e se o usuário já aceitou). [RF-CAR-06] _(ubíquo)_
- **RF14** (HU04) — O sistema DEVE listar os lançamentos da organização ativa do mais novo
  para o mais antigo, paginados, com filtros por tipo e período (datas em
  `America/Sao_Paulo`, intervalo de até 366 dias). [RF-CAR-06] _(ubíquo)_
- **RF15** (HU04) — QUANDO o usuário pedir o CSV com os mesmos filtros, o sistema DEVE
  devolver arquivo UTF-8 com BOM, separador `;`, valores em reais com vírgula e datas em
  `America/Sao_Paulo`; SE o resultado passar de 50 000 linhas, ENTÃO 422
  `CARTEIRA_EXPORTACAO_GRANDE_DEMAIS`. [RF-CAR-06] _(evento/indesejado)_
- **RF16** (HU04) — O sistema DEVE neutralizar no CSV células de texto que comecem com
  `=`, `+`, `-`, `@`, tabulação ou retorno (injeção de fórmula). _(ubíquo)_

Termos de Uso

- **RF17** (HU05) — QUANDO o usuário aceitar a versão atual dos Termos, o sistema DEVE
  registrar usuário, organização, versão, IP e data, e a auditoria
  `carteira.termos_aceitos`; SE a versão enviada não for a atual, ENTÃO 422
  `CARTEIRA_TERMOS_VERSAO_DESATUALIZADA`. [RF-CAR-07] (ADR-007) _(evento/indesejado)_
- **RF18** (HU05) — SE o usuário não tiver aceitado a versão atual dos Termos, ENTÃO o
  sistema DEVE recusar a recarga com 422 `CARTEIRA_TERMOS_NAO_ACEITOS`. [RF-CAR-07]
  _(indesejado)_

Recarga Pix

- **RF19** (HU01) — QUANDO o Admin ou Financeiro com conta verificada pedir uma recarga
  com `Idempotency-Key` e valor de 1 000 a 200 000 centavos, o sistema DEVE gravar a
  recarga `PENDENTE`, criar a cobrança Pix no gateway e devolver QR Code, Copia e Cola,
  link e expiração; SE o valor estiver fora do limite, ENTÃO 400
  `CARTEIRA_RECARGA_FORA_DO_LIMITE`. [RF-CAR-02, RF-CAR-03, RF-API-06] (ADR-008)
  _(evento/indesejado)_
- **RF20** (HU01) — SE o gateway falhar ao criar a cobrança, ENTÃO o sistema DEVE marcar a
  recarga como `FALHOU` e responder 502 `PAGAMENTO_COBRANCA_INDISPONIVEL` com mensagem
  genérica, deixando o detalhe só no log. _(indesejado)_
- **RF21** (HU02) — QUANDO chegar notificação do Mercado Pago, o sistema DEVE validar o
  `x-signature` em tempo constante com tolerância de 300 s e, se válida, enfileirar a
  conciliação e responder 200; SE inválida, ENTÃO 401
  `PAGAMENTO_WEBHOOK_ASSINATURA_INVALIDA` sem processar. [RF-CAR-04] _(evento/indesejado)_
- **RF22** (HU02) — QUANDO a conciliação rodar, o sistema DEVE consultar a order na API do
  Mercado Pago e só creditar se `status = processed`, `status_detail = accredited`,
  `integration_data.application_id` for o da aplicação, `external_reference` for a recarga
  e o valor pago for igual ao da recarga. [RF-CAR-04] (ADR-009) _(evento)_
- **RF23** (HU02) — O sistema DEVE creditar cada recarga no máximo uma vez, mesmo com
  notificações repetidas, simultâneas ou fora de ordem. [RF-CAR-05] _(ubíquo)_
- **RF24** (HU02) — QUANDO a recarga for confirmada, o sistema DEVE, na mesma transação,
  criar o `CREDITO`, marcar `CONFIRMADA` e registrar `carteira.recarga_confirmada` na
  auditoria e, depois do commit, publicar o evento de domínio `carteira.recarga_confirmada`,
  enfileirar o e-mail `RECARGA_CONFIRMADA` para quem criou a recarga e criar a notificação
  `carteira.recarga_confirmada` para os membros com `carteira:recarregar`.
  [RF-NOT-01, RF-NOT-02] _(evento)_
- **RF25** (HU02) — SE o pagamento chegar depois de a recarga estar `EXPIRADA` ou `FALHOU`,
  ENTÃO o sistema DEVE creditar do mesmo jeito (o dinheiro foi recebido). (ADR-009)
  _(indesejado)_
- **RF26** (HU02) — SE o valor pago divergir, ou a order de uma recarga confirmada for
  devolvida ou contestada, ENTÃO o sistema DEVE marcar a recarga como `EM_ANALISE`, NÃO
  DEVE creditar nem debitar automaticamente e DEVE notificar os Super Admins
  (`pagamentos.recarga_em_analise`). (ADR-009) _(indesejado)_
- **RF27** (HU02) — QUANDO a order estiver expirada ou cancelada e a recarga `PENDENTE`, o
  sistema DEVE marcá-la como `EXPIRADA`. _(evento)_
- **RF28** (HU02) — O sistema DEVE varrer as recargas `PENDENTE` a cada 120 s,
  enfileirando a conciliação das que têm cobrança e recuperando, pela mesma chave de
  idempotência, a cobrança das que ficaram sem referência por mais de 2 min. (ADR-008)
  _(ubíquo)_
- **RF29** (HU01) — O sistema DEVE listar as recargas da organização (paginado, filtro por
  status) e mostrar uma recarga pelo id. _(ubíquo)_

Pix simulado

- **RF30** (HU08) — ONDE `PAGAMENTOS_ADAPTADOR=simulado`, o sistema DEVE criar cobranças
  simuladas e aceitar `POST /v1/recargas/{id}/simular-pagamento`, que marca a cobrança como
  paga e dispara a mesma conciliação do webhook; com o adaptador real, a rota DEVE
  responder 404 `PAGAMENTO_SIMULACAO_INDISPONIVEL`. [DP-16] _(opcional)_
- **RF31** (HU08) — SE `NODE_ENV=production` e `PAGAMENTOS_ADAPTADOR=simulado`, ENTÃO a API
  NÃO DEVE subir. [DP-16] _(indesejado)_

## Requisitos Não-Funcionais

- **RNF01** — 100% de cobertura (linhas, ramos, funções) em `carteira/dominio`,
  `carteira/aplicacao` e no caminho de confirmação de `pagamentos/aplicacao` (RNF-12 do
  produto).
- **RNF02** — 50 reservas simultâneas de R$ 10,00 numa carteira com R$ 100,00: exatamente
  10 passam, 40 recebem `CARTEIRA_SALDO_INSUFICIENTE`, saldo final disponível 0 e
  reservado R$ 100,00 (integração com PostgreSQL real).
- **RNF03** — Reserva, captura e liberação com P95 ≤ 50 ms no banco local (200 execuções).
- **RNF04** — Webhook do Mercado Pago responde em P95 ≤ 200 ms (só valida e enfileira),
  muito abaixo dos 22 s do Mercado Pago.
- **RNF05** — Do webhook válido ao crédito: P95 ≤ 5 s no ambiente local com o gateway
  falso.
- **RNF06** — Exportação de 50 000 linhas em ≤ 10 s, em fluxo (sem carregar tudo em
  memória; leitura em lotes de 1 000).
- **RNF07** — Nenhum token do Mercado Pago, segredo de webhook, Copia e Cola ou e-mail do
  pagador em log (redação da 001 + campos acrescentados à lista).
- **RNF08** — Limite `financeiro` (30/min por organização, DP-22) em `POST /v1/recargas`.

## Design técnico

### Módulos e camadas

- `src/modulos/carteira/`
  - `dominio/`: `Carteira` (saldos e sequência atuais), `Lancamento` (fábricas por tipo,
    efeitos), `ReferenciaLancamento` (`tipo` em `RECARGA`, `PEDIDO`, `LANDING_PUBLICACAO`,
    `AJUSTE`; novas referências entram nesta lista), `SituacaoReserva` (aberta,
    capturada, liberada, a partir dos lançamentos da referência), `AceiteTermos`, erros
    `CARTEIRA_*`, `FormatadorReais` (só para mensagens e CSV).
  - `aplicacao/casos-de-uso/`: exportados `ReservarSaldoCasoDeUso`,
    `CapturarReservaCasoDeUso`, `LiberarReservaCasoDeUso`, `CobrarDiretoCasoDeUso`,
    `CreditarCasoDeUso`, `EstornarCapturaCasoDeUso`, `AjustarSaldoCasoDeUso`,
    `ConsultarSaldoCasoDeUso`; internos `ObterCarteiraCasoDeUso`,
    `ListarLancamentosCasoDeUso`, `ExportarExtratoCsvCasoDeUso`, `AceitarTermosCasoDeUso`,
    `ConsultarAceiteTermosCasoDeUso` (exportado, usado por `pagamentos`).
  - `aplicacao/portas/`: `CarteiraRepositorio` (`obterOuCriarBloqueada`, `obter`),
    `LancamentoRepositorio` (`inserir`, `ultimoDaCarteira`, `daReferencia`, `listar`,
    `percorrerEmLotes`), `TermosAceiteRepositorio`.
  - `infraestrutura/`: repositórios Prisma, TypedSQL `bloquear-carteira.sql`
    (`INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE`), publicador do SSE.
  - `apresentacao/`: `CarteiraControlador` (`/v1/carteira`).
- `src/modulos/pagamentos/`
  - `dominio/`: `Recarga` (máquina de estados, limites de valor, confirmar, expirar,
    falhar, colocar em análise), `SituacaoCobranca`, erros `PAGAMENTO_*`.
  - `aplicacao/casos-de-uso/`: `CriarRecargaCasoDeUso`, `ListarRecargasCasoDeUso`
    (aceita organização nula para a 010), `ObterRecargaCasoDeUso` (exportado, usado pela
    009), `ReceberNotificacaoMercadoPagoCasoDeUso`, `ConciliarRecargaCasoDeUso`,
    `RecuperarCobrancaCasoDeUso`, `VarrerRecargasPendentesCasoDeUso`,
    `SimularPagamentoCasoDeUso`.
  - `aplicacao/portas/`: `GatewayPixPorta`, `RecargaRepositorio`, `CarteiraPorta`
    (creditar e consultar aceite, implementada com os casos de uso da `carteira`),
    `ValidadorAssinaturaMercadoPagoPorta`, `EstadoPixSimuladoPorta` (Redis).
  - `infraestrutura/`: `MercadoPagoAdaptador` (`fetch` nativo, Zod nas respostas, tempo
    limite `MERCADO_PAGO_TIMEOUT_MS`), `PixSimuladoAdaptador`,
    `ValidadorAssinaturaMercadoPago` (`node:crypto` HMAC-SHA256 + `timingSafeEqual`),
    repositório Prisma, processador da fila `pagamentos-conciliacao`.
  - `apresentacao/`: `RecargasControlador` (`/v1/recargas`),
    `MercadoPagoWebhookControlador` (`/v1/webhooks/mercado-pago`).
- E-mail `RECARGA_CONFIRMADA` acrescentado aos modelos do módulo `notificacoes` (002).

### Contrato dos casos de uso de dinheiro (para 006, 008, 010)

Todos recebem `organizacaoId`, valores como `Dinheiro` (BRL) e `referencia:
{ tipo: TipoReferencia, id: uuid }`; participam da transação corrente (ou abrem uma);
devolvem `{ lancamentoIds, saldoDisponivel, saldoReservado }`; registram o autor
(`{ tipo: 'USUARIO' | 'CHAVE_API' | 'SISTEMA', id | null }`) no lançamento.

| Caso de uso | Entrada extra | Repetição da mesma operação | Recusas |
|---|---|---|---|
| `ReservarSaldo` | `valor`, `descricao` | mesma referência e valor → devolve a reserva existente | `CARTEIRA_SALDO_INSUFICIENTE`; mesma referência com valor diferente → `CARTEIRA_REFERENCIA_EM_USO` (409) |
| `CapturarReserva` | — | já capturada → devolve a captura | `CARTEIRA_RESERVA_INEXISTENTE`, `CARTEIRA_RESERVA_JA_LIBERADA` |
| `LiberarReserva` | — | já liberada → devolve a liberação | `CARTEIRA_RESERVA_INEXISTENTE`, `CARTEIRA_RESERVA_JA_CAPTURADA` |
| `CobrarDireto` | `valor`, `descricao` | já cobrada → devolve a cobrança | `CARTEIRA_SALDO_INSUFICIENTE`, `CARTEIRA_REFERENCIA_EM_USO` |
| `Creditar` | `valor`, `descricao` | já creditada → devolve o crédito | — |
| `EstornarCaptura` | `valor?` (padrão: capturado), `motivo`, `autorUsuarioId` | — | `CARTEIRA_RESERVA_INEXISTENTE` (sem captura), `CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO`, `CARTEIRA_ESTORNO_JA_REALIZADO` |
| `AjustarSaldo` | `valorCentavos` com sinal (≠ 0), `motivo`, `autorUsuarioId` | cada chamada é um ajuste (a rota da 010 usa `Idempotency-Key`) | `CARTEIRA_AJUSTE_SALDO_NEGATIVO` |
| `ConsultarSaldo` | — | leitura sem bloqueio | — |

Efeitos por tipo (`valor_centavos` sempre positivo; efeitos com sinal):

| Tipo | Efeito no disponível | Efeito no reservado |
|---|---|---|
| `CREDITO` | +v | 0 |
| `RESERVA` | −v | +v |
| `CAPTURA` | 0 | −v |
| `LIBERACAO` | +v | −v |
| `ESTORNO` | +v | 0 |
| `AJUSTE` | ±v | 0 |

### Fluxos principais

1. **Movimentação** (qualquer caso de uso de dinheiro): `emTransacao` → bloqueia a
   carteira (cria se não existir) → lê o último lançamento (saldos e sequência) → lê os
   lançamentos da referência (para RF06 a RF10) → domínio decide → insere lançamento(s)
   com `sequencia + 1` e saldos acumulados → `aposConfirmar` (uma vez por carteira e
   transação) publica `carteira.atualizada`. A restrição única (RF04) e as `CHECK` de saldo
   (RF02) são a última barreira se o código errar.
2. **Criar recarga** (`POST /v1/recargas`): guardas (sessão, `carteira:recarregar`, conta
   verificada, `@Idempotente()`, limite `financeiro`) → domínio valida valor → confere
   aceite dos Termos → transação curta grava `Recarga` `PENDENTE` (id UUID v7, adaptador
   atual) + auditoria `pagamentos.recarga_criada` → fora de transação,
   `GatewayPixPorta.criarCobranca({ recargaId, valor, emailPagador, descricao:
   "Recarga WabazSMS" })` → sucesso: grava referência, pagamento, Copia e Cola, QR Code,
   link e expiração da API → `201`. Falha: `FALHOU` + 502 (RF20). Order em `processing`
   sem dados do Pix: devolve `201` com `pix: null` e agenda `recuperar-cobranca` em 5 s; o
   app consulta `GET /v1/recargas/{id}` a cada 3 s enquanto `pix` for nulo.
3. **Webhook** (`POST /v1/webhooks/mercado-pago?data.id=<id>&type=order`, `@Publica`, sem
   cookie, sem guarda de `Origin`): lê `x-signature` (`ts`, `v1`) e `x-request-id`; monta o
   manifesto omitindo trechos ausentes e `data.id` em minúsculas; HMAC-SHA256 com
   `MERCADO_PAGO_WEBHOOK_SEGREDO`; compara em tempo constante; confere `|agora − ts| ≤ 300
   s` → `type` diferente de `order` responde 200 e ignora → enfileira
   `conciliar-recarga` com `{ referenciaGateway }` e `jobId`
   `conciliar-<referenciaGateway>-<ts>` → `200 { "recebido": true }`.
4. **Conciliar** (`ConciliarRecargaCasoDeUso`, job): `consultarCobranca(referencia)` →
   recarga pela referência (desconhecida: log `warn`, fim) → conforme a situação:
   - `PAGA` e valor igual → transação: bloqueia a recarga, se já `CONFIRMADA` termina; senão
     `Creditar` (referência `RECARGA`) + `CONFIRMADA` + auditoria (ator `SISTEMA`) →
     depois do commit: evento de domínio, e-mail, notificação (RF24).
   - `PAGA` com valor divergente → `EM_ANALISE` (RF26).
   - `ESTORNADA` ou `CONTESTADA` → `EM_ANALISE` se estava `CONFIRMADA`; `FALHOU` se não.
   - `EXPIRADA` ou `CANCELADA` → `EXPIRADA` se `PENDENTE` (RF27).
   - `AGUARDANDO` → nada.
   - Erro do gateway → o job falha e o BullMQ repete (5 tentativas, backoff da 001).
5. **Varredura** (Job Scheduler `varrer-recargas-pendentes`, 120 s): até 500 recargas
   `PENDENTE` mais antigas; com referência → enfileira conciliação (`jobId`
   `conciliar-<referencia>-varredura-<janela>`); sem referência há mais de 2 min →
   `recuperar-cobranca` (chama `criarCobranca` de novo com o mesmo `X-Idempotency-Key` = id
   da recarga; o Mercado Pago devolve a mesma order).
6. **Simular pagamento** (local): `SimularPagamentoCasoDeUso` marca no Redis
   `pix-simulado:<referencia>` como pago (valor opcional `valorPagoCentavos` para testar
   divergência) e enfileira a mesma conciliação → `202`.

### Contratos (API / dados)

Valores monetários no JSON: número inteiro em centavos com sufixo `Centavos` (sempre
inteiro seguro, RF13 da 001). Paginação `{ itens, total, pagina, tamanho }`.

| Método e rota | Acesso | Corpo / query | Resposta |
|---|---|---|---|
| `GET /v1/carteira` | `carteira:ler-saldo` | — | `200 CarteiraResumo` |
| `POST /v1/carteira/termos/aceitar` | `carteira:recarregar` | `{ versao }` | `204` |
| `GET /v1/carteira/lancamentos` | `carteira:ler-extrato` | `pagina`, `tamanho`, `tipo?` (lista separada por vírgula), `de?`, `ate?` (`AAAA-MM-DD`) | `200 { itens: Lancamento[], ... }` |
| `GET /v1/carteira/lancamentos.csv` | `carteira:ler-extrato` | `tipo?`, `de?`, `ate?` | `200 text/csv` |
| `POST /v1/recargas` | `carteira:recarregar`, conta verificada, `Idempotency-Key`, limite `financeiro` | `{ valorCentavos }` | `201 Recarga` |
| `GET /v1/recargas` | `carteira:ler-extrato` | `pagina`, `tamanho`, `status?` | `200 { itens: Recarga[], ... }` |
| `GET /v1/recargas/{id}` | `carteira:ler-extrato` | — | `200 Recarga` |
| `POST /v1/recargas/{id}/simular-pagamento` | `carteira:recarregar`; só adaptador simulado | `{ valorPagoCentavos? }` | `202` |
| `POST /v1/webhooks/mercado-pago` | `@Publica`, assinatura | query `data.id`, `type`; corpo ignorado | `200 { recebido: true }` |

`CarteiraResumo`:

```json
{
  "saldoDisponivelCentavos": 18450,
  "saldoReservadoCentavos": 1300,
  "termos": { "versaoAtual": "2026-12-03", "url": "https://wabazsms.com.br/termos", "aceitos": true },
  "recarga": { "minimaCentavos": 1000, "maximaCentavos": 200000 }
}
```

`Lancamento` (extrato):

```json
{
  "id": "0193a3f2-c000-7000-8000-000000000010",
  "tipo": "RESERVA",
  "valorCentavos": 1300,
  "efeitoDisponivelCentavos": -1300,
  "efeitoReservadoCentavos": 1300,
  "saldoDisponivelAposCentavos": 18450,
  "saldoReservadoAposCentavos": 1300,
  "referencia": { "tipo": "PEDIDO", "id": "0193a3f2-b000-7000-8000-000000000004" },
  "descricao": "Reserva do pedido Silver",
  "criadoEm": "2026-12-03T12:00:05.000Z"
}
```

Descrições padrão: `CREDITO` "Recarga Pix", `RESERVA` "Reserva do pedido <Nível>",
`CAPTURA` "Pedido <Nível> concluído", `LIBERACAO` "Valor liberado do pedido <Nível>",
`RESERVA`/`CAPTURA` de landing "Publicação de landing (<prazo>)", `ESTORNO` "Estorno:
<motivo>", `AJUSTE` "Ajuste manual: <motivo>" (ADR-005).

`Recarga`:

```json
{
  "id": "0193a3f2-d000-7000-8000-000000000020",
  "status": "PENDENTE",
  "valorCentavos": 5000,
  "pix": {
    "copiaECola": "00020126...",
    "qrCodeBase64": "iVBORw0KGgo...",
    "linkPagamento": "https://www.mercadopago.com.br/..."
  },
  "expiraEm": "2026-12-03T12:30:00.000Z",
  "confirmadaEm": null,
  "criadoEm": "2026-12-03T12:00:00.000Z",
  "simulavel": false
}
```

`status`: `PENDENTE`, `CONFIRMADA`, `EXPIRADA`, `FALHOU`, `EM_ANALISE`. No Pix simulado,
`copiaECola` = `PIX-SIMULADO-<id>`, `qrCodeBase64` e `linkPagamento` nulos, `simulavel:
true`.

**CSV** — nome `extrato-AAAA-MM-DD.csv`; cabeçalho
`data;tipo;descricao;valor;saldo_disponivel;saldo_reservado;referencia_tipo;referencia_id`;
data `dd/mm/aaaa HH:mm:ss` em `America/Sao_Paulo`; `valor` é o efeito no disponível
(`AJUSTE` e `RESERVA` negativos aparecem como `-13,00`; `CAPTURA` mostra `-13,00` do
reservado); valores com vírgula decimal sem separador de milhar; texto entre aspas
duplas quando necessário (RFC 4180) e neutralizado (RF16).

**Problem Details de saldo insuficiente** (extensão compatível, ADR-011):

```json
{
  "type": "about:blank",
  "title": "Regra de negócio",
  "status": 422,
  "detail": "Saldo insuficiente. Recarregue pelo menos R$ 3,50 para continuar.",
  "instance": "/v1/pedidos",
  "codigo": "CARTEIRA_SALDO_INSUFICIENTE",
  "rastreio": "0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61",
  "faltaCentavos": 350
}
```

**Porta `GatewayPixPorta`**

- `criarCobranca({ recargaId, valor: Dinheiro, emailPagador, descricao })` →
  `{ referenciaGateway, pagamentoGatewayId | null, copiaECola | null, qrCodeBase64 | null,
  linkPagamento | null, expiraEm | null, situacao }`. O adaptador real envia
  `X-Idempotency-Key = recargaId`, `external_reference = recargaId`, `total_amount` e
  `amount` em texto com duas casas (`"50.00"`, conversão inteira de centavos, sem
  ponto flutuante), `payer.email`, `payment_method { id: "pix", type: "bank_transfer" }` e
  `expiration_time = MERCADO_PAGO_PIX_EXPIRACAO`.
- `consultarCobranca(referenciaGateway)` → `{ situacao: 'AGUARDANDO' | 'PAGA' | 'EXPIRADA'
  | 'CANCELADA' | 'FALHOU' | 'ESTORNADA' | 'CONTESTADA', valorPago: Dinheiro | null,
  recargaId (external_reference), detalhe }`. O adaptador real recusa (erro de integração
  definitivo, log `error`) order com `integration_data.application_id` diferente de
  `MERCADO_PAGO_APLICACAO_ID`. Mapa: `processed/accredited` → `PAGA`;
  `action_required/*`, `processing`, `created` → `AGUARDANDO`; `expired` → `EXPIRADA`;
  `canceled` → `CANCELADA`; `failed` → `FALHOU`; `refunded` e
  `processed/partially_refunded` → `ESTORNADA`; `charged_back` → `CONTESTADA`; qualquer
  outro → `AGUARDANDO` com log `warn` (conservador: não credita).
- Erros: HTTP 5xx, 429 e tempo esgotado → `ErroDominio` `INTEGRACAO` temporário; 4xx →
  definitivo. Corpo da resposta só no log, com o token redigido.

**Eventos**

- Tempo real `carteira.atualizada`: `dados: { saldoDisponivelCentavos,
  saldoReservadoCentavos }` (canal da organização).
- Domínio `carteira.recarga_confirmada` (consumido pela 009): `{ recargaId,
  organizacaoId, usuarioId, valorCentavos, saldoDisponivelCentavos, confirmadaEm }`.

**Notificações** (`CriarNotificacaoCasoDeUso` da 003):

| `tipo` | Destinatários | Título / mensagem | `link` |
|---|---|---|---|
| `carteira.recarga_confirmada` | `{ permissao: "carteira:recarregar" }` | "Recarga confirmada" / "Recarga de R$ 50,00 confirmada. Saldo disponível: R$ 230,00." | `/carteira` |
| `pagamentos.recarga_em_analise` | `{ perfilPlataforma: "SUPER_ADMIN" }`, sem organização | "Recarga em análise" / "Uma recarga precisa de conferência manual." | `/admin/recargas/<id>` |

**E-mail `RECARGA_CONFIRMADA`**: para o usuário que criou a recarga; assunto "Recarga de
R$ 50,00 confirmada"; corpo com valor, data e hora em `America/Sao_Paulo`, organização e
link `APP_URL/carteira`. `jobId` `email-RECARGA_CONFIRMADA-<recargaId>`.

**Auditoria**: `pagamentos.recarga_criada`, `carteira.recarga_confirmada`,
`pagamentos.recarga_em_analise`, `carteira.termos_aceitos`, `carteira.ajuste_manual`,
`carteira.estorno`. Reserva, captura, liberação e cobrança direta ficam registradas no
próprio livro-caixa (autor, referência, data) e na auditoria do módulo que as pede
(ADR-012).

**Catálogo de erros**

| `codigo` | HTTP | Quando |
|---|---|---|
| `CARTEIRA_SALDO_INSUFICIENTE` | 422 | RF05, RF09 (com `faltaCentavos`) |
| `CARTEIRA_REFERENCIA_EM_USO` | 409 | mesma referência com valor diferente |
| `CARTEIRA_RESERVA_INEXISTENTE` | 409 | RF08, RF10 |
| `CARTEIRA_RESERVA_JA_CAPTURADA` | 409 | RF08 |
| `CARTEIRA_RESERVA_JA_LIBERADA` | 409 | RF08 |
| `CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO` | 422 | RF10 |
| `CARTEIRA_ESTORNO_JA_REALIZADO` | 409 | RF10 |
| `CARTEIRA_AJUSTE_SALDO_NEGATIVO` | 422 | RF11 |
| `CARTEIRA_TERMOS_NAO_ACEITOS` | 422 | RF18 |
| `CARTEIRA_TERMOS_VERSAO_DESATUALIZADA` | 422 | RF17 |
| `CARTEIRA_EXPORTACAO_GRANDE_DEMAIS` | 422 | RF15 |
| `CARTEIRA_RECARGA_FORA_DO_LIMITE` | 400 | RF19 |
| `PAGAMENTO_COBRANCA_INDISPONIVEL` | 502 | RF20 |
| `PAGAMENTO_RECARGA_NAO_ENCONTRADA` | 404 | recarga de outra organização ou inexistente |
| `PAGAMENTO_SIMULACAO_INDISPONIVEL` | 404 | RF30 |
| `PAGAMENTO_RECARGA_NAO_PENDENTE` | 409 | simular pagamento de recarga não pendente |
| `PAGAMENTO_WEBHOOK_ASSINATURA_INVALIDA` | 401 | RF21 |

### Modelo de dados

`prisma/schema/carteira.prisma`:

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `carteiras` | `id`, `organizacao_id` FK, `moeda` (`BRL`), `criado_em` | `unique(organizacao_id)` |
| `lancamentos` | `id`, `carteira_id` FK, `organizacao_id`, `sequencia` bigint, `tipo` (`TipoLancamento`), `valor_centavos` bigint, `efeito_disponivel_centavos` bigint, `efeito_reservado_centavos` bigint, `saldo_disponivel_apos_centavos` bigint, `saldo_reservado_apos_centavos` bigint, `referencia_tipo` text, `referencia_id` uuid, `descricao`, `motivo` null, `autor_tipo` (`USUARIO`/`CHAVE_API`/`SISTEMA`), `autor_id` null, `criado_em` | `unique(carteira_id, sequencia)`; `unique(tipo, referencia_tipo, referencia_id)`; `CHECK valor_centavos > 0`; `CHECK saldo_disponivel_apos_centavos >= 0`; `CHECK saldo_reservado_apos_centavos >= 0`; índices `(carteira_id, criado_em DESC)`, `(organizacao_id, tipo, criado_em)`, `(referencia_tipo, referencia_id)`; gatilho `lancamentos_imutavel` com `recusar_alteracao()` da 001 |
| `termos_aceites` | `id`, `usuario_id` FK, `organizacao_id` FK, `versao`, `ip` null, `aceito_em` | `unique(usuario_id, versao)` |

`prisma/schema/pagamentos.prisma`:

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `recargas` | `id`, `organizacao_id` FK, `usuario_id` FK, `valor_centavos` bigint, `status` (`StatusRecarga`), `adaptador` (`MERCADO_PAGO`/`SIMULADO`), `referencia_gateway` null, `pagamento_gateway_id` null, `copia_e_cola` null, `qr_code_base64` null, `link_pagamento` null, `expira_em` null, `confirmada_em` null, `valor_pago_centavos` null, `situacao_gateway` null (último `status/status_detail`), `motivo_analise` null, `criado_em`, `atualizado_em` | `unique(adaptador, referencia_gateway)`; `CHECK valor_centavos BETWEEN 1000 AND 200000`; índices `(organizacao_id, criado_em DESC)`, parcial `(criado_em) WHERE status = 'PENDENTE'` (SQL na migração) |

Redis: `pix-simulado:<referencia>` (JSON `{ situacao, valorCentavos, valorPagoCentavos }`,
TTL 24 h).

**Fila** `pagamentos-conciliacao`: jobs `conciliar-recarga`, `recuperar-cobranca` e Job
Scheduler `varrer-recargas-pendentes` (`every` = `PAGAMENTOS_VARREDURA_INTERVALO_SEGUNDOS`).
Padrões de retentativa da 001.

Migração local: `pnpm prisma migrate dev --name carteira_pix`.

### Integrações externas

- **Mercado Pago (Orders API)** — `POST /v1/orders` e `GET /v1/orders/{id}` em
  `MERCADO_PAGO_API_URL`, `Authorization: Bearer <MERCADO_PAGO_ACCESS_TOKEN>`. Nenhum teste
  nem agente chama o Mercado Pago: os testes do adaptador usam servidor HTTP falso local
  (`node:http`) com respostas montadas a partir do guia. A URL do webhook a cadastrar no
  painel é `API_URL/v1/webhooks/mercado-pago` com o evento "Order (Mercado Pago)" (tarefa
  do Gabriel).

### Configuração (novas variáveis; nomes, sem valores reais)

`PAGAMENTOS_ADAPTADOR` (`mercado-pago` | `simulado`; padrão local `simulado`; produção
recusa `simulado`), `MERCADO_PAGO_API_URL`, `MERCADO_PAGO_ACCESS_TOKEN`,
`MERCADO_PAGO_WEBHOOK_SEGREDO`, `MERCADO_PAGO_APLICACAO_ID`, `MERCADO_PAGO_PIX_EXPIRACAO`
(`PT30M`), `MERCADO_PAGO_WEBHOOK_TOLERANCIA_SEGUNDOS` (300), `MERCADO_PAGO_TIMEOUT_MS`
(10000), `PAGAMENTOS_VARREDURA_INTERVALO_SEGUNDOS` (120), `TERMOS_VERSAO_ATUAL`,
`TERMOS_URL`, `CARTEIRA_EXPORTACAO_MAXIMO_LINHAS` (50000). Com `mercado-pago`, as cinco
`MERCADO_PAGO_*` de credencial e URL são obrigatórias. Os limites de recarga (R$ 10,00 e
R$ 2.000,00) são constantes do domínio (RF-CAR-02), não variáveis.

### Seed local (extensão)

Para a "Organização Exemplo": `AJUSTE` de +20 000 centavos com motivo "Saldo de teste do
ambiente local" e referência fixa (idempotente), aceite dos Termos da versão atual para o
Admin, e uma recarga `CONFIRMADA` simulada de 5 000 centavos para o extrato ter exemplo.

## Dependências

- Specs 001, 002 e 003.
- Nenhuma biblioteca nova (cliente REST com `fetch`; HMAC e comparação com `node:crypto`).
- Guia `../wabazsms-docs/guias/integracoes/mercado-pago.md`.
- Consumidores: 006 (reserva, captura, liberação, estorno), 008 (cobrança direta), 009
  (evento `carteira.recarga_confirmada`, `ConsultarSaldo`, `ObterRecarga`), 010 (ajuste,
  listagem de recargas).

## Decisões técnicas (ADRs)

### ADR-001 — Saldo acumulado em cada lançamento, com sequência por carteira (atende: RF01 a RF03)
- **Contexto:** o saldo deve ser derivado do livro-caixa (RF-CAR-01) e lido rápido em toda
  reserva; somar todos os lançamentos a cada operação cresce sem limite.
- **Decisão:** cada lançamento grava efeitos e saldos "depois" e uma `sequencia`; o saldo
  atual é o do último lançamento, lido depois de bloquear a carteira. `CHECK` impede saldo
  negativo; gatilho impede alteração.
- **Motivo:** leitura O(1), trilha completa e conferível (a soma dos efeitos tem de bater
  com o último saldo; teste de integração confere). Descartado: coluna de saldo editável
  (anti-padrão da skill), `SUM` a cada operação (custo crescente).
- **Consequências:** toda inserção passa pelo bloqueio da carteira (serializa por
  organização, aceitável para 30 pedidos/min).

### ADR-002 — Carteira criada na primeira operação (atende: RF01)
- **Decisão:** `INSERT ... ON CONFLICT (organizacao_id) DO NOTHING` seguido de
  `SELECT ... FOR UPDATE`; leitura de saldo sem carteira devolve zero.
- **Motivo:** dispensa acoplar a criação da organização (002/003) à carteira.
  Descartado: criar no cadastro (dependência de `identidade` para `carteira`).

### ADR-003 — Reserva por referência, captura e liberação do valor integral, repetição sem efeito (atende: RF05 a RF08)
- **Contexto:** a 006 pode receber o mesmo evento de código duas vezes; trocas de provedor
  não mudam o preço do cliente.
- **Decisão:** uma reserva por referência; captura e liberação sempre do valor reservado
  inteiro; repetir a mesma operação devolve o lançamento existente; a operação oposta é
  recusada.
- **Motivo:** idempotência natural para filas e eventos, sem estado extra. Descartado:
  captura parcial (o PRD não prevê).

### ADR-004 — Cobrança direta é RESERVA + CAPTURA na mesma transação (atende: RF09)
- **Contexto:** a skill da carteira propõe isso para a landing; a 008 já conta com
  "cobrança direta".
- **Decisão:** sem tipo novo de lançamento; a referência (`LANDING_PUBLICACAO`) garante
  cobrança única.
- **Motivo:** mantém os seis tipos do PRD. Descartado: tipo `DEBITO` (fora do PRD).

### ADR-005 — Ajuste com sinal, sem saldo negativo, motivo visível no extrato (atende: RF11)
- **Contexto:** o PRD não diz como representar o sinal nem se o ajuste pode negativar.
- **Decisão:** `valor_centavos` positivo e efeito com sinal; o ajuste não pode deixar o
  disponível negativo (o reservado não muda); o motivo aparece no extrato do cliente
  ("Ajuste manual: <motivo>") e a tela da 010 avisa isso ao Super Admin.
- **Motivo:** saldo negativo quebraria a regra de reserva e não tem cobrança prevista;
  transparência com o cliente. Descartado: permitir negativo, esconder o motivo.

### ADR-006 — Estorno até o capturado, um por referência, volta ao disponível (atende: RF10)
- **Decisão:** `ESTORNO` aumenta o disponível; valor padrão é o capturado; um só estorno
  por referência (restrição única).
- **Motivo:** RF-ADM-03 e a skill ("nunca passa do capturado"). Descartado: vários estornos
  parciais (complexidade sem pedido no PRD).

### ADR-007 — Aceite dos Termos por usuário e versão, em rota própria (atende: RF17, RF18)
- **Contexto:** RF-CAR-07 pede informar antes da primeira recarga; não diz se o aceite é
  da pessoa ou da organização.
- **Decisão:** aceite por usuário e versão (`TERMOS_VERSAO_ATUAL`); quem recarrega precisa
  ter aceitado a versão atual; nova versão pede novo aceite.
- **Motivo:** o aceite é ato da pessoa (prova de ciência); rota separada mantém a recarga
  simples. Descartado: aceite por organização (outro membro não teria visto), aceite dentro
  do corpo da recarga (mistura duas ações na mesma idempotência).

### ADR-008 — Recarga em três passos com recuperação pela chave de idempotência do Mercado Pago (atende: RF19, RF20, RF28)
- **Contexto:** a skill `database` proíbe chamada externa dentro de transação; o processo
  pode morrer entre criar a order e gravá-la.
- **Decisão:** grava `PENDENTE` → chama o Mercado Pago fora de transação com
  `X-Idempotency-Key` = id da recarga → grava a cobrança. A varredura repete a criação com a
  mesma chave para recargas sem referência há mais de 2 min.
- **Motivo:** nenhuma order perdida nem duplicada. Descartado: chamar dentro da transação,
  criar a order antes de gravar a recarga (order órfã sem dono).

### ADR-009 — Webhook só enfileira; crédito pela consulta; exceções em análise manual (atende: RF21 a RF27)
- **Decisão:** o webhook valida e enfileira; a conciliação consulta a order e credita só
  `processed/accredited` com valor e aplicação conferidos; pagamento tardio de recarga
  `EXPIRADA`/`FALHOU` é creditado; valor divergente, devolução e contestação vão para
  `EM_ANALISE` com notificação ao Super Admin e nenhum débito automático.
- **Motivo:** guia e skill (nunca creditar pelo corpo do webhook); o dinheiro recebido não
  pode sumir; débito automático poderia negativar e gerar disputa. Descartado: debitar a
  carteira em contestação (pode deixar saldo negativo; o Super Admin decide e usa o ajuste).
- **Consequências:** o Super Admin trata as recargas em análise pelo painel (010).

### ADR-010 — Pix simulado com estado no Redis e a mesma conciliação (atende: RF30, RF31)
- **Decisão:** `PixSimuladoAdaptador` implementa a porta; "Simular pagamento" muda o estado
  no Redis e enfileira a conciliação real; produção recusa o adaptador (regra da 001 para
  `*_ADAPTADOR`).
- **Motivo:** o caminho de crédito testado localmente é o mesmo de produção. Descartado:
  creditar direto na rota de simulação (testaria outro caminho).

### ADR-011 — `faltaCentavos` como membro de extensão do Problem Details (atende: RF05, RF09)
- **Contexto:** RF-CAR-08 pede "indicar quanto falta"; o app quer preencher a recarga com o
  valor; o filtro da 001 não tem campos extras.
- **Decisão:** `ErroDominio` ganha `extensoes` opcionais públicas (só números e textos não
  sensíveis), copiadas para a raiz do Problem Details (RFC 9457 permite membros de
  extensão); a mensagem do `detail` também traz o valor formatado.
- **Motivo:** o app não precisa extrair número de texto. Descartado: só o texto (frágil).
- **Consequências:** mudança compatível na fundação, coberta por teste do filtro.

### ADR-012 — Livro-caixa como trilha de reserva/captura/liberação; auditoria explícita para crédito, ajuste, estorno e termos (atende: RF10, RF11, RF17, RF24)
- **Contexto:** RF-AUD-01 pede trilha de "toda ação de dinheiro".
- **Decisão:** lançamentos (imutáveis, com autor e referência) já são a trilha das
  operações automáticas; ações humanas ou de dinheiro externo (crédito, ajuste, estorno,
  aceite dos termos) também vão para `auditoria`; o módulo que pede a reserva audita a ação
  de negócio dele (ex.: `landing.publicada`).
- **Motivo:** evita duas trilhas iguais para cada reserva. Descartado: auditar cada
  lançamento (duplicação sem ganho).

### ADR-013 — Movimentação única com bloqueio, auditoria na transação e um `carteira.atualizada` por transação (atende: RF01 a RF11, RF12; implementação)
- **Contexto:** todos os casos de uso de dinheiro repetem o mesmo roteiro (bloquear, ler a
  referência, decidir, gravar, publicar), e a 006 pode encadear várias operações numa
  transação só.
- **Decisão:** `MovimentacaoCarteira.movimentar` faz o roteiro; o bloqueio é
  `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` com `$executeRaw`/`$queryRaw`
  (como a ADR-003.12, sem TypedSQL, que precisa de banco); a auditoria de crédito, ajuste,
  estorno e termos roda num retorno dentro da mesma transação; `aposConfirmar(acao, chave)`
  ganhou chave opcional e `carteira.atualizada:<carteiraId>` substitui a publicação
  anterior, então sai um evento por carteira e transação, com o saldo final.
- **Motivo:** uma regra só para concorrência e idempotência; auditoria nunca diverge do
  livro-caixa. Descartado: publicar a cada lançamento (eventos intermediários no SSE).

### ADR-014 — Erros e utilitários de domínio compartilhados (atende: RF05, RF11, RF15, RF19; implementação)
- **Decisão:** códigos novos `CARTEIRA_VALOR_INVALIDO`, `CARTEIRA_MOTIVO_INVALIDO` e
  `CARTEIRA_PERIODO_INVALIDO`; `CARTEIRA_TERMOS_NAO_ACEITOS`,
  `CARTEIRA_RECARGA_FORA_DO_LIMITE` e `ACESSO_SEM_ORGANIZACAO_ATIVA` são criados também em
  `pagamentos` (mesmo código, fábrica própria); limites da recarga, fuso de São Paulo e
  duração ISO 8601 ficam em `compartilhado/dominio`.
- **Motivo:** o ESLint de fronteiras proíbe um domínio importar outro; o app vê um código só.

### ADR-015 — Contrato fino dos casos de uso de dinheiro (atende: RF10, RF11; implementação)
- **Decisão:** `AjustarSaldo` recebe `valor: Dinheiro` com sinal, `autor` (Super Admin ou
  `SISTEMA`) e `ajusteId` opcional (fixo = idempotente, usado pelo seed); a referência é
  `AJUSTE/<ajusteId>`. `EstornarCaptura` repetido na mesma referência responde 409
  `CARTEIRA_ESTORNO_JA_REALIZADO` (ADR-006). As saídas trazem `lancamentoIds` e os saldos.
- **Motivo:** o tipo `Dinheiro` em toda a fronteira (skill `carteira-financeiro`); o seed
  precisa repetir sem duplicar.

### ADR-016 — Conciliação: como achar a recarga e casos de borda (atende: RF22 a RF27; implementação)
- **Decisão:** a recarga é achada pela referência do adaptador atual, conferindo o
  `external_reference` da order; sem referência gravada (order criada mas resposta perdida)
  é achada pelo `external_reference`. `EM_ANALISE` nunca muda sozinha. Devolução ou
  contestação de recarga ainda não confirmada vira `FALHOU`; `failed/expired` vira
  `EXPIRADA`. O valor pago é o `total_paid_amount` da order ou, na falta, o `paid_amount` do
  pagamento. Order sem recarga correspondente é ignorada com log `warn`.
- **Motivo:** pagamento tardio e resposta perdida não deixam dinheiro sem dono (RF25);
  nenhuma decisão automática sobre o que o Super Admin está analisando.

### ADR-017 — Detalhes do cliente do Mercado Pago (atende: RF20 a RF22, RNF07; implementação)
- **Decisão:** o webhook usa só `data.id` e `type` da query (o corpo é ignorado); 423, 429,
  5xx, tempo esgotado e falha de rede são temporários (repetem pela fila), outros 4xx e
  order de outra aplicação (inclusive sem `application_id`) são definitivos
  (`UnrecoverableError`, log `error`); o log leva só operação, status, duração e códigos de
  erro. São **quatro** as variáveis obrigatórias com `mercado-pago` (`API_URL`,
  `ACCESS_TOKEN`, `WEBHOOK_SEGREDO`, `APLICACAO_ID`; a seção Configuração dizia "cinco");
  `MERCADO_PAGO_PIX_EXPIRACAO` é validada entre 30 min e 30 dias.
- **Motivo:** guia do Mercado Pago e RNF07; não medido com Mercado Pago real (só servidor
  HTTP falso local).

### ADR-018 — Pix simulado: referência, prazo e rota (atende: RF30, RF31; implementação)
- **Decisão:** referência `SIM-<recargaId>` e Copia e Cola `PIX-SIMULADO-<recargaId>`, sem QR
  Code; estado no Redis com TTL de 24 h (sem registro = expirada); `simulavel` = adaptador
  `SIMULADO` e status `PENDENTE`; a rota de simulação responde 202 e recusa recarga que não
  é simulável. O simulado também guarda a idempotência pela recarga.
- **Motivo:** mesmo comportamento observável do Mercado Pago, sem rede.

### ADR-019 — CSV do extrato (atende: RF15, RF16, RNF06; implementação)
- **Decisão:** neutralização de fórmula por célula (prefixo `'` em `= + - @` e tab/CR) e
  aspas só quando preciso; envio em fluxo com `@Res()` tipado pelo recorte `RespostaCsv`,
  lotes de 1 000 por cursor de `sequencia`; o limite de linhas é conferido antes do
  primeiro byte; nome `extrato-<AAAA-MM-DD de São Paulo>.csv`.
- **Motivo:** arquivo grande sem carregar tudo em memória; teste unitário sem Express.

### ADR-020 — Avisos depois do commit (atende: RF24, RF26; implementação)
- **Decisão:** notificação no app (`carteira.recarga_confirmada` para quem tem
  `carteira:recarregar`), e-mail `RECARGA_CONFIRMADA` ao usuário que criou a recarga e aviso
  `pagamentos.recarga_em_analise` aos Super Admins rodam no `aposConfirmar`; falha neles é
  logada e não desfaz o crédito.
- **Motivo:** o crédito é a verdade; aviso perdido não pode devolver dinheiro.

### ADR-021 — Seed local da carteira (atende: seção Seed local; implementação)
- **Decisão:** `CarteiraLocalSemeador` faz o ajuste pelo caso de uso com `ajusteId` fixo e o
  aceite do Admin; `RecargasLocaisSemeador` grava a recarga `CONFIRMADA` `SIMULADO` com id
  fixo (`createMany` com `skipDuplicates`) e credita pela `CarteiraPorta` (crédito único por
  recarga). Saldo esperado: R$ 250,00.
- **Motivo:** idempotente e pelo mesmo caminho de crédito da conciliação.

### ADR-022 — Migração sem banco e o que ficou sem validação (atende: plano, passos 3 e 12)
- **Contexto:** o Docker ficou desligado durante a execução, por decisão do Gabriel.
- **Decisão:** `20261203231540_carteira_pix` gerada com `prisma migrate diff` entre o schema
  anterior e o novo, com os `CHECK`s, o gatilho `lancamentos_imutavel` e o índice parcial `recargas_pendentes_idx` acrescentados à mão.
  Os testes `carteira.integracao.spec.ts` (50 reservas simultâneas, gatilho, CHECKs, filtros
  e CSV) e `pagamentos.integracao.spec.ts` (order, webhook assinado, conciliação pela fila,
  crédito único, análise, 401, log) foram escritos e **não executados**. Também sem
  validação real: repositórios `.prisma.ts`/`.redis.ts`, o SQL da migração, o seed e a API
  no ar. Validado: `pnpm check` (unitários), injeção de dependências do `AppModulo`
  resolvida sem subir a API e `pnpm openapi:exportar`.
- **Consequências:** quando o Docker voltar, rodar `pnpm prisma:migrar` (não deve haver
  diferença), `pnpm test:integration` e `pnpm seed:local`, e testar a recarga simulada no app.

## Riscos e trade-offs

- Simulador do painel do Mercado Pago assina sem `id:` (lição do WABAZ) → a validação
  segue a regra oficial de omitir trechos ausentes e o crédito sempre depende da consulta.
- `MERCADO_PAGO_APLICACAO_ID` errado bloquearia todos os créditos → recargas ficam
  `PENDENTE`, log `error` por order; o Gabriel confere a variável no primeiro teste em
  sandbox.
- Bloqueio da carteira serializa operações da mesma organização → aceitável no volume do
  PRD (30 pedidos em andamento, 30/min).
- Pagamento após 24 h de uma recarga sem referência recuperada → a varredura recupera pela
  chave de idempotência; se o Mercado Pago não guardar a chave tanto tempo, a recarga fica
  `PENDENTE` e aparece no painel (010).
- Termos ainda em rascunho jurídico (DP-07) → a versão é configurável; nova versão exige
  novo aceite.

## Critérios de aceitação

Unitários (Jest; portas e relógio falsos) e de integração (Testcontainers com PostgreSQL
e Redis; servidor HTTP falso do Mercado Pago; `EnviadorEmail` falso).

- [ ] (RF01) Sequência CREDITO 10 000, RESERVA 1 300, CAPTURA 1 300, RESERVA 900,
  LIBERACAO 900, AJUSTE −500 DEVE deixar disponível 8 200 e reservado 0, e a soma dos
  efeitos DEVE bater com o último saldo gravado. (integração)
- [ ] (RF02) `UPDATE lancamentos SET valor_centavos = 1` e `DELETE FROM lancamentos` DEVEM
  falhar no banco; inserir direto um lançamento com saldo depois negativo DEVE violar a
  `CHECK`. (integração)
- [ ] (RF03, RNF02) 50 reservas simultâneas de 1 000 com saldo 10 000: exatamente 10
  sucessos e 40 `CARTEIRA_SALDO_INSUFICIENTE`; disponível 0 e reservado 10 000.
  (integração)
- [ ] (RF04, RF23) Duas conciliações simultâneas da mesma order paga DEVEM gerar um único
  `CREDITO`. (integração)
- [ ] (RF05) Reserva de 1 300 com disponível 950 DEVE dar 422 `CARTEIRA_SALDO_INSUFICIENTE`
  com `faltaCentavos: 350` e `detail` contendo "R$ 3,50". (unitário + integração do filtro)
- [ ] (RF06, RF07, RF08) Capturar duas vezes DEVE devolver o mesmo lançamento; liberar
  depois de capturar DEVE dar 409 `CARTEIRA_RESERVA_JA_CAPTURADA`; capturar depois de
  liberar DEVE dar 409 `CARTEIRA_RESERVA_JA_LIBERADA`; capturar sem reserva DEVE dar 409
  `CARTEIRA_RESERVA_INEXISTENTE`; reservar a mesma referência com outro valor DEVE dar 409
  `CARTEIRA_REFERENCIA_EM_USO`. (unitário + integração)
- [ ] (RF09) Cobrança direta de 1 500 com saldo 2 000 DEVE criar RESERVA e CAPTURA com a
  mesma referência e deixar disponível 500 e reservado 0; repetir DEVE devolver os mesmos
  lançamentos. (integração)
- [ ] (RF10) Estorno de 1 300 de pedido capturado DEVE criar `ESTORNO` e auditoria
  `carteira.estorno`; estorno de 1 400 DEVE dar 422; segundo estorno DEVE dar 409.
  (integração)
- [ ] (RF11) Ajuste de −20 000 com disponível 15 000 DEVE dar 422
  `CARTEIRA_AJUSTE_SALDO_NEGATIVO`; ajuste de +5 000 com motivo "Teste" (5 caracteres) DEVE
  criar `AJUSTE` e auditoria com valor e motivo; motivo de 4 caracteres DEVE dar 400.
  (unitário + integração)
- [ ] (RF12) Uma cobrança direta (dois lançamentos) DEVE publicar exatamente um
  `carteira.atualizada` com o saldo final; transação revertida NÃO DEVE publicar.
  (integração)
- [ ] (RF13) `GET /v1/carteira` de organização sem carteira DEVE devolver zeros e
  `termos.aceitos: false`; Operador DEVE conseguir ler. (integração)
- [ ] (RF14) Filtro `tipo=RESERVA,CAPTURA&de=2026-12-01&ate=2026-12-01` DEVE incluir
  lançamento de 01/12 23:30 em São Paulo (02/12 02:30 UTC) e excluir o de 02/12 00:10 em
  São Paulo; intervalo de 367 dias DEVE dar 400. (integração)
- [ ] (RF15) O CSV DEVE começar com o BOM `EF BB BF`, usar `;`, mostrar `-13,00` para a
  reserva de 1 300 e data em `dd/mm/aaaa`; com limite de teste 10 e 11 lançamentos DEVE dar
  422 `CARTEIRA_EXPORTACAO_GRANDE_DEMAIS`. (integração)
- [ ] (RF16) Ajuste com motivo `=HYPERLINK("x")` DEVE sair no CSV como `'=HYPERLINK(""x"")`
  entre aspas. (unitário)
- [ ] (RF17) Aceitar versão diferente da atual DEVE dar 422
  `CARTEIRA_TERMOS_VERSAO_DESATUALIZADA`; aceitar a atual duas vezes DEVE manter um registro.
  (integração)
- [ ] (RF18) Recarga sem aceite DEVE dar 422 `CARTEIRA_TERMOS_NAO_ACEITOS` sem chamar o
  gateway. (integração)
- [ ] (RF19) Recarga de 5 000 com o servidor falso DEVE responder 201 com `pix.copiaECola`,
  enviar ao servidor `X-Idempotency-Key` igual ao id, `total_amount: "50.00"`,
  `external_reference` igual ao id e `expiration_time: "PT30M"`; valor 999 ou 200 001 DEVE
  dar 400 `CARTEIRA_RECARGA_FORA_DO_LIMITE`; Operador DEVE receber 403; sem
  `Idempotency-Key`, 400 `IDEMPOTENCIA_CHAVE_AUSENTE`; repetir com a mesma chave DEVE
  devolver a mesma recarga com `Idempotent-Replayed: true`. (integração)
- [ ] (RF20) Servidor falso respondendo 500 DEVE levar a 502
  `PAGAMENTO_COBRANCA_INDISPONIVEL`, recarga `FALHOU` e nenhum corpo do Mercado Pago na
  resposta. (integração)
- [ ] (RF21) Assinatura correta DEVE responder 200 e enfileirar um job; `v1` alterado, `ts`
  com 301 s de diferença ou cabeçalho ausente DEVEM dar 401 sem job; manifesto sem
  `x-request-id` DEVE ser montado sem o trecho `request-id:`. (unitário + integração)
- [ ] (RF22) Order `processed/accredited` com `application_id` diferente NÃO DEVE creditar;
  com valor pago 4 999 para recarga de 5 000 DEVE ir a `EM_ANALISE`. (integração)
- [ ] (RF24) A confirmação DEVE criar `CREDITO`, enfileirar `email-RECARGA_CONFIRMADA-<id>`,
  criar notificações para Admin e Financeiro (não para Operador) e emitir
  `carteira.recarga_confirmada` com `saldoDisponivelCentavos`. (integração)
- [ ] (RF25) Recarga `EXPIRADA` com order depois paga DEVE ser creditada e ficar
  `CONFIRMADA`. (integração)
- [ ] (RF26) Order `refunded` de recarga `CONFIRMADA` DEVE levar a `EM_ANALISE`, sem
  lançamento novo, com notificação aos Super Admins. (integração)
- [ ] (RF27) Order `expired` com recarga `PENDENTE` DEVE levar a `EXPIRADA`. (integração)
- [ ] (RF28) Recarga `PENDENTE` sem referência há 3 min (relógio falso) DEVE ser recuperada
  pela varredura com a mesma `X-Idempotency-Key`. (integração)
- [ ] (RF29) `GET /v1/recargas?status=CONFIRMADA` DEVE trazer só as confirmadas da
  organização ativa; recarga de outra organização DEVE dar 404
  `PAGAMENTO_RECARGA_NAO_ENCONTRADA`. (integração)
- [ ] (RF30) Com o adaptador simulado, `simular-pagamento` DEVE levar a recarga a
  `CONFIRMADA` com crédito em até 5 s; com o adaptador do Mercado Pago (servidor falso), DEVE
  dar 404 `PAGAMENTO_SIMULACAO_INDISPONIVEL`. (integração)
- [ ] (RF31) A configuração com `NODE_ENV=production` e `PAGAMENTOS_ADAPTADOR=simulado` DEVE
  falhar na validação. (unitário)
- [ ] (RNF01) `pnpm test:cobertura` DEVE mostrar 100% em `carteira/dominio`,
  `carteira/aplicacao` e no caso de uso de conciliação.
- [ ] (RNF07) Os logs dos testes de recarga e webhook NÃO DEVEM conter o token de teste, o
  segredo de webhook de teste nem o Copia e Cola. (integração com captura de log)

## Plano de implementação

1. Extensão `extensoes` do `ErroDominio` e do filtro (001), com teste.
2. Domínio `carteira` (efeitos, saldos, situação da reserva, termos, erros) com 100% de
   cobertura.
3. Schemas `carteira.prisma` e `pagamentos.prisma`, `CHECK`, gatilho, índices parciais;
   migração local `carteira_pix`.
4. Repositórios e TypedSQL `bloquear-carteira.sql`; casos de uso de dinheiro exportados;
   testes de concorrência.
5. Publicação de `carteira.atualizada` (uma por transação e carteira).
6. `GET /v1/carteira`, extrato e CSV; termos.
7. Domínio `Recarga`; `GatewayPixPorta`; `PixSimuladoAdaptador`; `MercadoPagoAdaptador`
   com servidor falso.
8. `CriarRecargaCasoDeUso` e rotas de recarga; simulação.
9. Validador de assinatura, webhook, fila `pagamentos-conciliacao`, conciliação, varredura e
   recuperação.
10. E-mail `RECARGA_CONFIRMADA`, notificações, evento de domínio e auditoria.
11. Variáveis no esquema Zod e no exemplo de ambiente; seed local.
12. `pnpm openapi:exportar`, `pnpm check`, `pnpm test:integration`; propagar ADRs ao
    `.spec/prd.md`.

## Skills relacionadas

- `.agents/skills/carteira-financeiro/` — livro-caixa, reserva, captura, estorno, testes.
- `.agents/skills/pagamentos-mercadopago/` — Orders API, webhook, conciliação.
- `.agents/skills/database/` — bloqueio de linha, `CHECK`, gatilho, índices.
- `.agents/skills/filas-tarefas/` — conciliação, varredura, `jobId` determinístico.
- `.agents/skills/seguranca/` — assinatura em tempo constante, segredos, CSV.
- `.agents/skills/logs-erros/` — `CARTEIRA_*`, `PAGAMENTO_*`, mensagens genéricas.
- `.agents/skills/tecnologias/prisma/`, `tecnologias/bullmq/`, `tecnologias/redis/`,
  `tecnologias/jest/`, `tecnologias/testcontainers/`.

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
