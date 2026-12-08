# Spec 006 — Pedidos de número

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`). Escrita sem rodada de perguntas, por ordem do Gabriel (02/12/2026):
> as lacunas foram decididas pela recomendação técnica e estão registradas como ADR.

| Campo | Valor |
|-------|-------|
| ID | 006 |
| Slug | `pedidos` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-04 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Permitir que o cliente compre um número de WhatsApp do Brasil no nível Bronze, Silver ou
Gold, veja o preço antes, aceite a regra de venda concluída, receba o número em até 10 s
e o código em tempo real, cancele quando permitido, peça novo SMS grátis e acompanhe a
linha do tempo, com o dinheiro reservado, capturado ou liberado sempre do jeito certo
(RF-PED-01 a RF-PED-13, RF-NOT-02 de pedido, RNF-02, DP-01 a DP-03, DP-22).

## Contexto

Dependências prontas: 001 (fundação: `@Idempotente()`, `@LimitarRequisicoes('financeiro')`,
`GerenciadorTransacao`, `PublicadorEventos`, `PublicadorTempoReal`, `RegistradorAuditoria`,
filas), 002 (sessão, `@ExigeContaVerificada()`), 003 (`pedidos:criar`, `pedidos:ler`,
`plataforma:configurar`, `plataforma:financeiro`, `CriarNotificacaoCasoDeUso`, SSE
`GET /v1/eventos`), 004 (`ReservarSaldo`, `CapturarReserva`, `LiberarReserva`,
`EstornarCaptura`, erro `CARTEIRA_SALDO_INSUFICIENTE` com `faltaCentavos`) e 005
(`SolicitarNumero`, `CancelarTentativa`, `ConcluirTentativa`, `PedirNovoSms`,
`ConsultarTentativa`, `ConsultarDisponibilidadeNiveis`, `ListarTentativasDoPedido`,
eventos `provedores.codigo_recebido` e `provedores.tentativa_encerrada`).

Decisões do PRD aplicadas: DP-01 (preço por nível definido pelo Super Admin; nível sem
preço indisponível; valores de exemplo só no ambiente local: Bronze R$ 9,00, Silver
R$ 13,00, Gold R$ 19,00), DP-02 (janela de 20 min; Bronze 1, Silver até 2, Gold até 3
tentativas; janela dividida igualmente; cancela no provedor respeitando o mínimo e troca),
DP-03 (novo SMS grátis enquanto a janela estiver aberta e o provedor permitir), ADR-012 do
produto (código entregue é venda concluída).

Consumidores desta spec: 007 (ativação na WABA, ouve os eventos de pedido e liga o seu
adaptador ao ponto de extensão `ativacaoWaba`), 009 (rotas públicas `/v1/publica/pedidos`
e webhooks de saída com os mesmos casos de uso e eventos) e 010 (rotas do painel para
preços e estorno, cujos casos de uso ficam aqui).

## Escopo

**Dentro do escopo**
- Módulo `pedidos`: tabelas `precos_niveis`, `pedidos`, `eventos_pedido`.
- Consulta de preços e disponibilidade por nível com o aviso de venda concluída.
- Criação de pedido com `Idempotency-Key`, limite de 30 em andamento, reserva, compra do
  número e resposta com o número.
- Recebimento do código, captura, novos códigos sem nova cobrança.
- Troca de provedor por tentativa (Silver e Gold), expiração com liberação, conclusão.
- Cancelamento pelo cliente depois do tempo mínimo do provedor.
- Novo SMS grátis.
- Linha do tempo, listagem com filtros, detalhe.
- Eventos de domínio `pedido.*`, SSE `pedido.atualizado`, notificações
  `pedido.codigo_recebido` e `pedido.expirado`.
- Ponto de extensão `ativacaoWaba` (porta `AtivacaoWabaPorta`) e consulta interna do
  pedido para a 007.
- Casos de uso `DefinirPrecoNivelCasoDeUso` e `EstornarPedidoCasoDeUso` (rotas na 010).
- Apagar o código do pedido após 30 dias (RF-PED-13).
- Varredura de consistência (pedidos parados, eventos perdidos).

**Fora do escopo**
- Escolha e chamadas de provedor, tentativas e custos (spec 005).
- Livro-caixa (spec 004).
- Etapas da ativação na WABA (spec 007): aqui só o ponto de extensão.
- Rotas `/v1/publica/*` e webhooks de saída (spec 009).
- Rotas e telas do painel (spec 010).
- Escolha de DDD ou operadora, outros países e serviços.
- Reembolso automático depois do código entregue (proibido pelo RF-PED-07).
- Reaproveitar o mesmo número em outro pedido.

## Histórias de usuário

- **HU01** — Como Admin ou Operador, quero ver o preço de cada nível e se ele está
  disponível antes de comprar, para escolher.
- **HU02** — Como Admin ou Operador, quero comprar um número num nível, aceitando a regra
  de venda concluída, e ver o número na hora, para usar no WhatsApp.
- **HU03** — Como Admin ou Operador, quero ver o código assim que ele chegar, para ativar
  o WhatsApp sem demora.
- **HU04** — Como cliente, quero que o valor volte inteiro se o código não chegar, e que o
  sistema troque de provedor sozinho no Silver e no Gold, para não perder dinheiro.
- **HU05** — Como Admin ou Operador, quero cancelar um pedido sem código depois do tempo
  mínimo, para recuperar o valor e tentar de novo.
- **HU06** — Como Admin ou Operador, quero pedir um novo SMS no mesmo número enquanto a
  janela estiver aberta, sem pagar de novo.
- **HU07** — Como membro da organização, quero listar e filtrar pedidos e ver a linha do
  tempo de cada um, para acompanhar e conferir.
- **HU08** — Como Super Admin, quero definir o preço de cada nível e estornar um pedido com
  motivo, para operar o negócio.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin, Operador | Compram, cancelam, pedem novo SMS. |
| Financeiro | Lê pedidos e preços. |
| Super Admin | Preços e estorno (rotas na 010). |
| Integrador (API pública, 009) | Usa os mesmos casos de uso por chave de API. |
| Módulos `provedores`, `carteira`, `meta` | Número e código; dinheiro; ativação na WABA. |
| App (`wabazsms-app`) | Tela de compra, detalhe com código em tempo real, listagem. |

## Requisitos Funcionais (EARS)

Preço e disponibilidade

- **RF01** (HU01) — O sistema DEVE informar, por nível, o preço em centavos (ou nulo), se
  está disponível, o máximo de tentativas, a janela em minutos e o texto do aviso de venda
  concluída. [RF-PED-02, RF-PED-08] _(ubíquo)_
- **RF02** (HU01) — O sistema DEVE considerar indisponível o nível sem preço ou sem
  provedor candidato com custo até o preço. [DP-01] _(ubíquo)_

Criação

- **RF03** (HU02) — QUANDO o Admin ou Operador com conta verificada criar um pedido com
  `Idempotency-Key`, nível disponível e `aceiteVendaConcluida: true`, o sistema DEVE, numa
  transação, reservar o preço do nível na carteira, criar o pedido `CRIADO` com o preço
  congelado e registrar `CRIADO` na linha do tempo; depois, obter o número pelo roteamento
  e responder `201` com o pedido `AGUARDANDO_CODIGO` e o número. [RF-PED-01, RF-PED-03,
  RF-API-06] (ADR-002) _(evento)_
- **RF04** (HU02) — SE o nível estiver sem preço, ENTÃO o sistema DEVE responder 422
  `PEDIDO_NIVEL_INDISPONIVEL`; SE não houver candidato no cache antes de reservar, ENTÃO
  503 `PEDIDO_SEM_NUMERO_DISPONIVEL` sem criar pedido. [DP-01] (ADR-003) _(indesejado)_
- **RF05** (HU02) — SE o saldo disponível for menor que o preço, ENTÃO o sistema DEVE
  responder 422 `CARTEIRA_SALDO_INSUFICIENTE` com `faltaCentavos` e não criar o pedido.
  [RF-CAR-08] _(indesejado)_
- **RF06** (HU02) — SE a organização já tiver 30 pedidos em andamento (`CRIADO` ou
  `AGUARDANDO_CODIGO`), ENTÃO o sistema DEVE responder 422 `PEDIDO_LIMITE_EM_ANDAMENTO`
  sem reservar. [RF-PED-10] (ADR-001) _(indesejado)_
- **RF07** (HU02) — SE `aceiteVendaConcluida` não for `true`, ENTÃO o sistema DEVE responder
  400 de validação; o pedido DEVE guardar o horário do aceite. [RF-PED-08] _(indesejado)_
- **RF08** (HU04) — SE o roteamento não conseguir número dentro de 10 s, ENTÃO o sistema
  DEVE marcar o pedido `CANCELADO` com motivo `SEM_NUMERO_DISPONIVEL`, liberar a reserva
  integralmente e responder `201` com esse pedido. (ADR-003) _(indesejado)_
- **RF09** (HU02) — QUANDO o número for obtido, o sistema DEVE gravar número, tentativa
  atual, prazo da tentativa e horário a partir do qual pode cancelar, registrar
  `NUMERO_OBTIDO` e `AGUARDANDO_CODIGO` na linha do tempo e publicar `pedido.numero_obtido`.
  [RF-PED-03, RF-PED-11] _(evento)_

Código

- **RF10** (HU03) — QUANDO o primeiro código da tentativa atual chegar num pedido
  `AGUARDANDO_CODIGO`, o sistema DEVE, numa transação, gravar o código, passar a
  `CODIGO_RECEBIDO`, capturar a reserva e registrar `CODIGO_RECEBIDO`; depois do commit,
  publicar `pedido.codigo_recebido`, `pedido.atualizado` e notificar quem criou o pedido.
  [RF-PED-04, RF-PED-07] _(evento)_
- **RF11** (HU06) — QUANDO chegar um código diferente num pedido `CODIGO_RECEBIDO` (novo
  SMS), o sistema DEVE atualizar o código, registrar `NOVO_CODIGO_RECEBIDO` e publicar os
  eventos, sem nova cobrança. [RF-PED-09, DP-03] _(evento)_
- **RF12** (HU03) — SE o código chegar para pedido já `CANCELADO` ou `EXPIRADO`, ou para
  uma tentativa que não é a atual, ENTÃO o sistema DEVE ignorá-lo e registrar log `warn`
  sem cobrar. _(indesejado)_

Janela, troca e expiração

- **RF13** (HU04) — O sistema DEVE fixar a janela do pedido em 20 min a partir da criação e
  dar a cada tentativa o prazo `min(início + janela ÷ tentativas máximas, fim da janela,
  prazo máximo do provedor)`; a última tentativa possível vai até
  `min(fim da janela, prazo máximo do provedor)`. [DP-02] (ADR-004) _(ubíquo)_
- **RF14** (HU04) — QUANDO o prazo de uma tentativa sem código acabar num pedido Silver ou
  Gold com tentativas sobrando, candidato disponível e ao menos 120 s de janela, o sistema
  DEVE cancelar a tentativa no provedor, obter outro número de outro provedor, registrar
  `NOVO_NUMERO` e publicar `pedido.numero_obtido` com o novo número. [RF-ROT-04,
  RF-ROT-05, DP-02] _(evento)_
- **RF15** (HU04) — SE no fim da tentativa não houver troca possível, ENTÃO o sistema DEVE
  manter a tentativa até `min(fim da janela, prazo máximo do provedor)`; SE a nova compra
  falhar depois de cancelar a anterior, ENTÃO DEVE cancelar o pedido com motivo
  `SEM_NUMERO_DISPONIVEL` e liberar a reserva. (ADR-004) _(indesejado)_
- **RF16** (HU04) — QUANDO a janela (ou a última tentativa) acabar com o pedido
  `AGUARDANDO_CODIGO`, o sistema DEVE cancelar no provedor e, se o provedor não tiver
  entregado código, marcar `EXPIRADO`, liberar a reserva integralmente, registrar
  `EXPIRADO`, publicar `pedido.expirado` e notificar quem criou; SE o provedor responder que
  o código já chegou, ENTÃO DEVE aplicar o RF10 e concluir. [RF-PED-05] _(evento)_
- **RF17** (HU03) — QUANDO a janela acabar com o pedido `CODIGO_RECEBIDO`, o sistema DEVE
  marcá-lo `CONCLUIDO`, registrar `CONCLUIDO`, publicar `pedido.concluido` e pedir a
  conclusão da tentativa no provedor. [RF-PED-07] _(evento)_
- **RF18** (HU04) — QUANDO o provedor encerrar a tentativa atual por conta própria, o
  sistema DEVE tratar como fim da tentativa (RF14 a RF16) na hora. _(evento)_

Cancelamento e novo SMS

- **RF19** (HU05) — QUANDO o cliente cancelar um pedido `AGUARDANDO_CODIGO` depois de
  `cancelavelApos`, com `Idempotency-Key`, o sistema DEVE cancelar a tentativa no provedor,
  marcar `CANCELADO` com motivo `CLIENTE`, liberar a reserva integralmente, registrar
  `CANCELADO`, auditar e publicar `pedido.cancelado`. [RF-PED-06] (ADR-005) _(evento)_
- **RF20** (HU05) — SE o cancelamento for pedido antes de `cancelavelApos`, ENTÃO o sistema
  DEVE responder 422 `PEDIDO_CANCELAMENTO_ANTES_DO_TEMPO` com `cancelavelApos`; SE o pedido
  não estiver `AGUARDANDO_CODIGO`, ENTÃO 409 `PEDIDO_CANCELAMENTO_NAO_PERMITIDO`; SE o
  provedor responder que o código já chegou, ENTÃO DEVE aplicar o RF10 e responder 409
  `PEDIDO_CODIGO_JA_RECEBIDO`. [RF-PED-06, RF-PED-07] _(indesejado)_
- **RF21** (HU06) — QUANDO o cliente pedir novo SMS num pedido `CODIGO_RECEBIDO`, com a
  janela aberta, provedor que suporta e sem outro pedido de novo SMS nos últimos 60 s, o
  sistema DEVE pedir ao provedor, registrar `NOVO_SMS_SOLICITADO` e não gerar lançamento;
  senão, 422 `PEDIDO_NOVO_SMS_INDISPONIVEL`. [RF-PED-09, DP-03] _(evento/indesejado)_

Consulta

- **RF22** (HU07) — O sistema DEVE mostrar o pedido com status, nível, preço, número,
  código, prazos, se pode cancelar e pedir novo SMS, tentativa atual e máxima, quem criou,
  origem (app ou API), ativação na WABA pedida e a linha do tempo com horário de cada
  etapa, sem nome nem custo de provedor. [RF-PED-11] _(ubíquo)_
- **RF23** (HU07) — O sistema DEVE listar os pedidos da organização ativa do mais novo para
  o mais antigo, paginados, com filtros por status (um ou mais), nível, período (datas em
  `America/Sao_Paulo`, até 366 dias) e usuário. [RF-PED-12] _(ubíquo)_
- **RF24** (HU07) — SE o pedido não for da organização ativa, ENTÃO o sistema DEVE responder
  404 `PEDIDO_NAO_ENCONTRADO`. _(indesejado)_

Tempo real e notificações

- **RF25** (HU03) — QUANDO o pedido mudar de status, de número ou de código, o sistema DEVE
  publicar `pedido.atualizado` `{ id }` no canal da organização depois do commit.
  [RF-PED-04] _(evento)_
- **RF26** (HU03, HU04) — ONDE o pedido tiver sido criado pelo app, o sistema DEVE criar
  notificação para quem o criou em `pedido.codigo_recebido` e `pedido.expirado`, sem o
  código no texto. [RF-NOT-02] (ADR-009) _(opcional)_

Extensão WABA

- **RF27** (HU02) — QUANDO o pedido vier com `ativacaoWaba: { wabaId, nomeExibicao }`, o
  sistema DEVE chamar `AtivacaoWabaPorta.preparar` na transação de criação; SE a porta
  recusar, ENTÃO a criação DEVE ser desfeita inteira (sem reserva); sem a spec 007
  instalada, DEVE responder 422 `PEDIDO_ATIVACAO_WABA_INDISPONIVEL`. [RF-META-05] (ADR-007)
  _(opcional/indesejado)_

Administração (casos de uso; rotas na 010)

- **RF28** (HU08) — QUANDO o Super Admin definir o preço de um nível (100 a 100 000
  centavos) ou removê-lo, o sistema DEVE gravar, auditar `pedidos.preco_definido` e aplicar
  só a pedidos novos; valor fora da faixa DEVE dar 400 `PEDIDO_PRECO_INVALIDO`.
  [RF-ADM-01, DP-01] _(evento/indesejado)_
- **RF29** (HU08) — QUANDO o Super Admin estornar um pedido com valor capturado, com motivo,
  o sistema DEVE chamar o estorno da carteira (até o capturado), gravar valor e horário no
  pedido, registrar `ESTORNADO`, auditar e publicar `pedido.estornado`; SE o pedido não
  tiver captura, ENTÃO 409 `PEDIDO_ESTORNO_NAO_PERMITIDO`. [RF-ADM-03] (ADR-010)
  _(evento/indesejado)_

Retenção e consistência

- **RF30** (HU07) — O sistema DEVE apagar, uma vez por dia, o código dos pedidos com código
  recebido há mais de 30 dias e marcar `codigoApagado`. [RF-PED-13] _(ubíquo)_
- **RF31** (HU04) — O sistema DEVE varrer a cada 60 s: pedidos `CRIADO` há mais de 30 s
  (anexa a tentativa com número, se existir; senão cancela e libera), pedidos aguardando
  cuja tentativa já tem código (aplica RF10) e pedidos com janela ou tentativa vencida sem
  job (aplica RF14 a RF17). (ADR-008) _(ubíquo)_

## Requisitos Não-Funcionais

- **RNF01** — `POST /v1/pedidos` com o provedor Simulado: P95 ≤ 1 s; com servidores falsos
  respondendo em 2 s: P95 ≤ 10 s (RNF-02 do produto); orçamento de compra
  `PEDIDOS_ORCAMENTO_OBTER_NUMERO_MS` (10 000).
- **RNF02** — Do evento `provedores.codigo_recebido` ao SSE `pedido.atualizado`: P95 ≤ 1 s
  local.
- **RNF03** — 40 criações simultâneas numa organização com 25 em andamento e saldo
  suficiente: exatamente 5 sucessos e 35 `PEDIDO_LIMITE_EM_ANDAMENTO`, sem reserva sobrando
  (integração).
- **RNF04** — Listagem com 100 000 pedidos na organização: P95 ≤ 150 ms para a primeira
  página com filtros (índices abaixo).
- **RNF05** — O nome, o custo e a referência do provedor nunca aparecem em resposta, evento
  ou notificação do módulo (teste de contrato do OpenAPI e dos eventos).
- **RNF06** — Código recebido nunca em log, notificação ou auditoria (redação da 001 +
  teste com captura de log).
- **RNF07** — Cobertura ≥ 80%; 100% na máquina de estados do pedido, no cálculo de prazos e
  nos casos de uso que movimentam dinheiro.

## Design técnico

### Módulos e camadas

`src/modulos/pedidos/`:

- `dominio/`: `Pedido` (máquina de estados, prazos, `podeCancelar`, `podeSolicitarNovoSms`),
  `Nivel` (`BRONZE`, `SILVER`, `GOLD`), `PrecoNivel`, `EventoPedido` (tipos da linha do
  tempo e descrição), `CalculadoraPrazos` (RF13), `AVISO_VENDA_CONCLUIDA` (texto), erros
  `PEDIDO_*`.
- `aplicacao/casos-de-uso/`: `ConsultarPrecosCasoDeUso`, `CriarPedidoCasoDeUso`,
  `ObterPedidoCasoDeUso`, `ListarPedidosCasoDeUso`, `CancelarPedidoCasoDeUso`,
  `SolicitarNovoSmsCasoDeUso`, `RegistrarCodigoPedidoCasoDeUso`,
  `EncerrarTentativaPedidoCasoDeUso` (fim de tentativa: troca, espera ou expiração),
  `ExpirarPedidoCasoDeUso`, `VarrerPedidosCasoDeUso`, `LimparCodigosPedidosCasoDeUso`,
  `DefinirPrecoNivelCasoDeUso` (010), `EstornarPedidoCasoDeUso` (010),
  `ConsultarPedidoInternoCasoDeUso` (007 e 009), `ListarPedidosPlataformaCasoDeUso` (010,
  sem filtro de organização obrigatório).
- `aplicacao/portas/`: `PedidoRepositorio`, `EventoPedidoRepositorio`,
  `PrecoNivelRepositorio`, `CarteiraPorta` (casos de uso da 004), `NumerosPorta` (casos de
  uso da 005), `AtivacaoWabaPorta` (`ativacao-waba.porta.ts`, ADR-007),
  `AgendadorPedidosPorta` (BullMQ), `NotificadorPorta` (003), `UsuariosPorta` (nomes, 002).
- `infraestrutura/`: repositórios Prisma, TypedSQL `bloquear-pedido.sql` e
  `contar-em-andamento.sql`, adaptadores das portas, `AtivacaoWabaDesativada` (adaptador
  padrão), ouvintes `@OnEvent('provedores.codigo_recebido')` e
  `@OnEvent('provedores.tentativa_encerrada')`, processadores das filas.
- `apresentacao/`: `PrecosControlador` (`/v1/precos`), `PedidosControlador` (`/v1/pedidos`).

### Máquina de estados do pedido

```text
CRIADO ──► AGUARDANDO_CODIGO ──► CODIGO_RECEBIDO ──► CONCLUIDO
   │              │   ▲ (troca de número: continua AGUARDANDO_CODIGO)
   │              ├──► CANCELADO (CLIENTE | SEM_NUMERO_DISPONIVEL na troca)
   │              └──► EXPIRADO
   └──► CANCELADO (SEM_NUMERO_DISPONIVEL)
```

Dinheiro por transição: criação = `RESERVA`; `CODIGO_RECEBIDO` = `CAPTURA`; `CANCELADO` e
`EXPIRADO` = `LIBERACAO`; estorno manual = `ESTORNO` (status não muda). Referência
`{ tipo: 'PEDIDO', id: pedidoId }` em todos.

### Fluxos principais

1. **Criar** (`CriarPedidoCasoDeUso`, entrada `{ organizacaoId, usuarioId, chaveApiId |
   null, nivel, aceiteVendaConcluida, ativacaoWaba | null }`):
   1. Preço do nível (sem preço → RF04).
   2. `ConsultarDisponibilidadeNiveis` com o preço (sem candidato → 503, RF04).
   3. Transação 1: `ReservarSaldo` (bloqueia a carteira e serializa a organização) →
      conta em andamento (≥ 30 → RF06, desfaz) → grava pedido `CRIADO` (id UUID v7, preço
      congelado, `janela_expira_em = agora + 20 min`, `tentativas_maximas` do nível) →
      `AtivacaoWabaPorta.preparar` se houver → evento `CRIADO` na linha do tempo →
      auditoria `pedido.criado` → `aposConfirmar`: agenda `expirar-pedido`.
   4. Fora de transação: `SolicitarNumero({ pedidoId, organizacaoId, nivel, ordemTentativa:
      1, precoVendaCentavos, prazoOrcamentoEm: criadoEm + 10 s })`.
   5. Transação 2 (bloqueia o pedido): sucesso → `AGUARDANDO_CODIGO` (RF09) e agenda
      `fim-tentativa` no prazo da tentativa; falha → `CANCELADO`/`SEM_NUMERO_DISPONIVEL` +
      `LiberarReserva` (RF08).
   6. Depois do commit: eventos de domínio, SSE; resposta `201 PedidoDetalhe`.
2. **Código** (ouvinte de `provedores.codigo_recebido`, `RegistrarCodigoPedidoCasoDeUso`):
   `ConsultarTentativa` (código atual) → transação bloqueia o pedido → RF10, RF11 ou RF12 →
   `CapturarReserva` (idempotente) → depois do commit, eventos, SSE, notificação.
3. **Fim de tentativa** (job `fim-tentativa`, `jobId` `fim-tentativa-<pedidoId>-<ordem>`,
   ou ouvinte de `provedores.tentativa_encerrada`): se o pedido não está
   `AGUARDANDO_CODIGO` ou a tentativa não é a atual, termina → se há tentativa sobrando,
   janela restante ≥ 120 s e `ConsultarDisponibilidadeNiveis({ pedidoId })` diz que há
   candidato → `CancelarTentativa(TROCA)` (se `CODIGO_JA_RECEBIDO`, aplica o fluxo 2 e
   termina) → `SolicitarNumero(ordem + 1)` → transação: novo número (`NOVO_NUMERO`) ou
   cancelamento `SEM_NUMERO_DISPONIVEL` com liberação (RF15) → senão, se a tentativa ainda
   vale (prazo máximo do provedor e janela no futuro), reagenda `fim-tentativa` para
   `min(fim da janela, prazo máximo do provedor)` → senão, `ExpirarPedido`.
4. **Expirar** (job `expirar-pedido`, `jobId` `expirar-pedido-<pedidoId>`):
   `AGUARDANDO_CODIGO` → `CancelarTentativa(EXPIRACAO)` fora de transação → transação
   bloqueia o pedido e confere que continua sem código → `EXPIRADO` + `LiberarReserva`
   (RF16); `CODIGO_JA_RECEBIDO` → fluxo 2 e `CONCLUIDO`; `CODIGO_RECEBIDO` → `CONCLUIDO` +
   `ConcluirTentativa` (RF17).
5. **Cancelar** (`POST /v1/pedidos/{id}/cancelar`): confere status e `cancelavelApos` →
   `CancelarTentativa(CLIENTE)` fora de transação (`CANCELADA` ou `CANCELAMENTO_PENDENTE`
   seguem; `CODIGO_JA_RECEBIDO` → fluxo 2 e 409) → transação bloqueia o pedido e confere
   que continua `AGUARDANDO_CODIGO` → `CANCELADO` + `LiberarReserva` + auditoria
   `pedido.cancelado` → eventos.
6. **Novo SMS** (`POST /v1/pedidos/{id}/novo-sms`): confere RF21 → `PedirNovoSms` →
   grava `novo_sms_solicitado_em` e `NOVO_SMS_SOLICITADO`.

Toda chamada à 005 que fala com o fornecedor fica fora de transação; a transação seguinte
sempre bloqueia o pedido e confere o estado de novo (o código pode ter chegado no meio).

### Contratos (API / dados)

| Método e rota | Acesso | Corpo / query | Resposta |
|---|---|---|---|
| `GET /v1/precos` | `pedidos:ler` | — | `200 Precos` |
| `POST /v1/pedidos` | `pedidos:criar`, conta verificada, `Idempotency-Key`, limite `financeiro` | `{ nivel, aceiteVendaConcluida: true, ativacaoWaba? }` | `201 PedidoDetalhe` |
| `GET /v1/pedidos` | `pedidos:ler` | `pagina`, `tamanho`, `status?` (lista separada por vírgula), `nivel?`, `de?`, `ate?` (`AAAA-MM-DD`), `usuarioId?` | `200 { itens: PedidoResumo[], total, pagina, tamanho }` |
| `GET /v1/pedidos/{id}` | `pedidos:ler` | — | `200 PedidoDetalhe` |
| `POST /v1/pedidos/{id}/cancelar` | `pedidos:criar`, `Idempotency-Key` | — | `200 PedidoDetalhe` |
| `POST /v1/pedidos/{id}/novo-sms` | `pedidos:criar` | — | `200 PedidoDetalhe` |

`nivel`: `BRONZE` | `SILVER` | `GOLD` (maiúsculas, como nos demais enums).
`ativacaoWaba`: `{ wabaId: uuid, nomeExibicao: string 3..80 sem quebra de linha }`. Quem
tem `pedidos:criar` (Admin, Operador) também tem `meta:ler`, então a rota não exige
permissão extra. A rota pública da 009 (`POST /v1/publica/pedidos`, corpo `{ nivel }`)
chama o mesmo caso de uso com `aceiteVendaConcluida: true` (o integrador aceitou a regra
nos Termos ao criar a chave) e `ativacaoWaba: null`.

`Precos`:

```json
{
  "itens": [
    { "nivel": "BRONZE", "precoCentavos": 900, "disponivel": true, "tentativasMaximas": 1, "janelaMinutos": 20 },
    { "nivel": "SILVER", "precoCentavos": 1300, "disponivel": true, "tentativasMaximas": 2, "janelaMinutos": 20 },
    { "nivel": "GOLD", "precoCentavos": null, "disponivel": false, "tentativasMaximas": 3, "janelaMinutos": 20 }
  ],
  "avisoVendaConcluida": "Quando o código chega, a compra está concluída e o valor é cobrado, mesmo que o WhatsApp ou a Meta recusem ou bloqueiem o número depois. Se o código não chegar dentro da janela, o valor volta inteiro para o seu saldo."
}
```

A 009 expõe `itens` com `nivel`, `precoCentavos` e `disponivel`.

`PedidoDetalhe`:

```json
{
  "id": "0193a3f2-b000-7000-8000-000000000004",
  "nivel": "SILVER",
  "status": "AGUARDANDO_CODIGO",
  "motivoCancelamento": null,
  "precoCentavos": 1300,
  "numeroTelefone": "+5511988427310",
  "codigoRecebido": null,
  "codigoRecebidoEm": null,
  "codigoApagado": false,
  "janelaExpiraEm": "2026-12-03T12:20:00.000Z",
  "tentativaPrazoEm": "2026-12-03T12:10:01.000Z",
  "cancelavelApos": "2026-12-03T12:02:01.000Z",
  "podeCancelar": false,
  "podeSolicitarNovoSms": false,
  "tentativaAtual": 1,
  "tentativasMaximas": 2,
  "criadoPor": { "usuarioId": "0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61", "nome": "Maria Souza" },
  "origem": "APP",
  "ativacaoWaba": null,
  "estorno": null,
  "linhaDoTempo": [
    { "tipo": "CRIADO", "ocorridoEm": "2026-12-03T12:00:00.000Z", "descricao": "Pedido criado" },
    { "tipo": "NUMERO_OBTIDO", "ocorridoEm": "2026-12-03T12:00:01.000Z", "descricao": "Número obtido: +55 11 98842-7310" },
    { "tipo": "AGUARDANDO_CODIGO", "ocorridoEm": "2026-12-03T12:00:01.000Z", "descricao": "Aguardando o código" }
  ],
  "criadoEm": "2026-12-03T12:00:00.000Z",
  "atualizadoEm": "2026-12-03T12:00:01.000Z",
  "finalizadoEm": null
}
```

`podeCancelar` = `AGUARDANDO_CODIGO` e agora ≥ `cancelavelApos`. `podeSolicitarNovoSms` =
`CODIGO_RECEBIDO`, janela aberta, provedor suporta e último pedido há mais de 60 s. O app
recalcula `podeCancelar` pelo relógio quando `cancelavelApos` passar. `estorno`: `{
valorCentavos, estornadoEm } | null`. `PedidoResumo`: `{ id, nivel, status, precoCentavos,
numeroTelefone, codigoRecebido, criadoPor, origem, criadoEm, finalizadoEm }`.

Tipos da linha do tempo: `CRIADO`, `NUMERO_OBTIDO`, `AGUARDANDO_CODIGO`, `NOVO_NUMERO`,
`CODIGO_RECEBIDO`, `NOVO_SMS_SOLICITADO`, `NOVO_CODIGO_RECEBIDO`, `CONCLUIDO`, `CANCELADO`,
`EXPIRADO`, `ESTORNADO`. A descrição é gerada na leitura; `dados` nunca guarda o código.

**Eventos de domínio** (publicados depois do commit; consumidos por 007 e 009):

| Evento | Dados |
|---|---|
| `pedido.numero_obtido` | `{ pedidoId, organizacaoId, numeroTelefone, ordemTentativa, ativacaoWaba: { wabaId, nomeExibicao } \| null, ocorridoEm }` (repetido a cada número novo) |
| `pedido.codigo_recebido` | `{ pedidoId, organizacaoId, primeiroCodigo, ocorridoEm }` (sem o código; quem precisa lê por `ConsultarPedidoInterno`) |
| `pedido.cancelado` | `{ pedidoId, organizacaoId, motivo: 'CLIENTE' \| 'SEM_NUMERO_DISPONIVEL', ocorridoEm }` |
| `pedido.expirado` | `{ pedidoId, organizacaoId, ocorridoEm }` |
| `pedido.concluido` | `{ pedidoId, organizacaoId, ocorridoEm }` |
| `pedido.estornado` | `{ pedidoId, organizacaoId, valorCentavos, ocorridoEm }` |

Cada um também publica o SSE `pedido.atualizado` `{ id }`.

**`ConsultarPedidoInternoCasoDeUso`** (007 e 009) → `{ id, organizacaoId, usuarioId,
chaveApiId, nivel, status, precoCentavos, numeroTelefone, codigoRecebido,
codigoRecebidoEm, janelaExpiraEm, tentativaAtual, ativacaoWaba, criadoEm, atualizadoEm }`.

**Porta `AtivacaoWabaPorta`** (`pedidos/aplicacao/portas/ativacao-waba.porta.ts`):
`preparar({ organizacaoId, pedidoId, usuarioId, wabaId, nomeExibicao }): Promise<void>`,
chamada dentro da transação de criação, depois de gravar o pedido. Adaptador padrão
`AtivacaoWabaDesativada` lança `PEDIDO_ATIVACAO_WABA_INDISPONIVEL`; a 007 troca a ligação
no `PedidosModulo` pelo adaptador dela.

**Notificações** (003; destino `{ usuarioIds: [criador] }`, só origem `APP`):

| `tipo` | Título / mensagem | `link` |
|---|---|---|
| `pedido.codigo_recebido` | "Código recebido" / "O código do número +55 11 98842-7310 chegou." | `/pedidos/<id>` |
| `pedido.expirado` | "Pedido expirado" / "O pedido Silver do número +55 11 98842-7310 terminou sem código. R$ 13,00 voltaram para o seu saldo." | `/pedidos/<id>` |

**Auditoria**: `pedido.criado` (reserva; ator `USUARIO` ou `CHAVE_API`), `pedido.cancelado`
(cliente), `pedido.estornado` (motivo, valor), `pedidos.preco_definido` (nível, valor
anterior e novo). Captura, liberação e expiração automáticas ficam no livro-caixa (ADR-012
da 004) e na linha do tempo.

**Catálogo de erros**

| `codigo` | HTTP | Quando |
|---|---|---|
| `PEDIDO_NIVEL_INDISPONIVEL` | 422 | RF04 (sem preço) |
| `PEDIDO_SEM_NUMERO_DISPONIVEL` | 503 | RF04 (sem candidato antes de criar) |
| `PEDIDO_LIMITE_EM_ANDAMENTO` | 422 | RF06 |
| `PEDIDO_NAO_ENCONTRADO` | 404 | RF24 |
| `PEDIDO_CANCELAMENTO_NAO_PERMITIDO` | 409 | RF20 |
| `PEDIDO_CANCELAMENTO_ANTES_DO_TEMPO` | 422 | RF20 (extensão `cancelavelApos`) |
| `PEDIDO_CODIGO_JA_RECEBIDO` | 409 | RF20 |
| `PEDIDO_NOVO_SMS_INDISPONIVEL` | 422 | RF21 |
| `PEDIDO_ATIVACAO_WABA_INDISPONIVEL` | 422 | RF27 |
| `PEDIDO_ESTORNO_NAO_PERMITIDO` | 409 | RF29 |
| `PEDIDO_PRECO_INVALIDO` | 400 | RF28 |

Também aparecem nas rotas: `CARTEIRA_SALDO_INSUFICIENTE` (004), `IDEMPOTENCIA_*` e
`LIMITE_REQUISICOES_EXCEDIDO` (001), `ACESSO_*` e `ORGANIZACAO_BLOQUEADA` (003),
`IDENTIDADE_EMAIL_NAO_CONFIRMADO` e `IDENTIDADE_CADASTRO_INCOMPLETO` (002).

### Modelo de dados

`prisma/schema/pedidos.prisma`:

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `precos_niveis` | `nivel` (`Nivel`, PK), `preco_centavos` bigint null, `atualizado_por_usuario_id` FK, `atualizado_em` | `CHECK preco_centavos BETWEEN 100 AND 100000` |
| `pedidos` | `id`, `organizacao_id` FK, `usuario_id` FK, `chave_api_id` uuid null, `nivel`, `status` (`StatusPedido`), `motivo_cancelamento` null, `preco_centavos` bigint, `numero_telefone` null, `tentativa_atual_id` uuid null, `tentativa_atual_ordem` int, `tentativas_maximas` int, `janela_expira_em`, `tentativa_prazo_em` null, `cancelavel_apos` null, `suporta_novo_sms` bool, `codigo_recebido` null, `codigo_recebido_em` null, `codigo_apagado_em` null, `novo_sms_solicitado_em` null, `ativacao_waba` jsonb null, `aceite_venda_concluida_em`, `finalizado_em` null, `estorno_centavos` bigint null, `estornado_em` null, `criado_em`, `atualizado_em` | índices `(organizacao_id, criado_em DESC)`, `(organizacao_id, status, criado_em DESC)`, `(organizacao_id, nivel, criado_em DESC)`, `(organizacao_id, usuario_id, criado_em DESC)`, parcial `(organizacao_id) WHERE status IN ('CRIADO','AGUARDANDO_CODIGO')`, `(status, janela_expira_em)`, parcial `(codigo_recebido_em) WHERE codigo_recebido IS NOT NULL` |
| `eventos_pedido` | `id`, `pedido_id` FK, `tipo` (`TipoEventoPedido`), `ocorrido_em`, `dados` jsonb | índice `(pedido_id, ocorrido_em)` |

A migração também acrescenta a FK `tentativas.pedido_id → pedidos.id` (tabela da 005).
Índices parciais em SQL na migração. Migração local:
`pnpm prisma migrate dev --name pedidos`.

**Filas**: `pedidos-ciclo` (jobs atrasados `fim-tentativa` e `expirar-pedido`, `jobId`
determinístico sem `:`), `pedidos-manutencao` (Job Scheduler `varrer-pedidos` a cada
`PEDIDOS_VARREDURA_INTERVALO_SEGUNDOS`; `limpar-codigos` cron `15 4 * * *`
`America/Sao_Paulo`). Filas próprias, separadas das da 005 (um processador por fila).

### Integrações externas

Nenhuma direta: provedores pela 005, dinheiro pela 004.

### Configuração (novas variáveis; nomes, sem valores reais)

`PEDIDOS_JANELA_SEGUNDOS` (1200), `PEDIDOS_TENTATIVAS_BRONZE` (1),
`PEDIDOS_TENTATIVAS_SILVER` (2), `PEDIDOS_TENTATIVAS_GOLD` (3),
`PEDIDOS_LIMITE_EM_ANDAMENTO` (30), `PEDIDOS_ORCAMENTO_OBTER_NUMERO_MS` (10000),
`PEDIDOS_TEMPO_MINIMO_TENTATIVA_SEGUNDOS` (120), `PEDIDOS_NOVO_SMS_INTERVALO_SEGUNDOS` (60),
`PEDIDOS_RETENCAO_CODIGO_DIAS` (30), `PEDIDOS_VARREDURA_INTERVALO_SEGUNDOS` (60).

### Seed local (extensão)

Preços de exemplo só no ambiente local (DP-01): Bronze 900, Silver 1 300, Gold 1 900. Em
produção nenhum preço é criado (nível indisponível até o Super Admin definir).

## Dependências

- Specs 001 a 005.
- Nenhuma biblioteca nova.
- Consumidores: 007 (porta `AtivacaoWabaPorta`, eventos, `ConsultarPedidoInterno`), 009
  (casos de uso de pedido e preços, eventos), 010 (preços, estorno, listagem da
  plataforma).

## Decisões técnicas (ADRs)

### ADR-001 — "Em andamento" é `CRIADO` ou `AGUARDANDO_CODIGO` (atende: RF06)
- **Contexto:** RF-PED-10 limita 30 pedidos em andamento sem definir o termo; pedido com
  código já foi pago e só espera o fim da janela.
- **Decisão:** contam só pedidos sem código e não finalizados; a contagem acontece na
  transação da reserva, que bloqueia a carteira (serializa a organização).
- **Motivo:** o limite protege dinheiro reservado e números ativos sem código. Descartado:
  contar `CODIGO_RECEBIDO` (bloquearia compras por até 20 min sem risco). Contar sem
  bloqueio (corrida).

### ADR-002 — Compra do número síncrona com orçamento de 10 s (atende: RF03, RF08, RNF01)
- **Contexto:** RNF-02 do produto: número em até 10 s; a skill `database` proíbe chamada
  externa em transação.
- **Decisão:** reserva e pedido numa transação; compra fora dela, ainda na mesma
  requisição; resultado numa segunda transação; a resposta `201` já traz o número.
- **Motivo:** o cliente vê o número na resposta, sem esperar SSE; o orçamento evita
  requisição presa. Descartado: compra em fila (latência e mais um salto), compra dentro da
  transação (trava a carteira durante a chamada).
- **Consequências:** queda do processo entre as transações deixa o pedido `CRIADO`; a
  varredura resolve (ADR-008).

### ADR-003 — Sem número: 503 antes de criar ou `201 CANCELADO` depois (atende: RF04, RF08)
- **Decisão:** a consulta ao cache antes da transação evita criar pedido quando nenhum
  provedor está disponível (503, nada gravado); se a compra falhar depois da reserva, o
  pedido vira `CANCELADO`/`SEM_NUMERO_DISPONIVEL` com liberação, e a resposta é `201` com
  esse pedido (a repetição com a mesma `Idempotency-Key` devolve o mesmo).
- **Motivo:** histórico fiel e idempotência estável. Descartado: apagar o pedido (some o
  rastro da reserva e da liberação), responder erro depois de gravar (a idempotência da 001
  apagaria a chave e uma nova tentativa criaria outro pedido).

### ADR-004 — Prazo por tentativa e troca só quando há para onde trocar (atende: RF13 a RF15)
- **Contexto:** DP-02 divide a janela entre as tentativas e manda cancelar e trocar; o
  provedor pode ter janela menor (OnlineSim 15 min) e pode não haver outro candidato.
- **Decisão:** prazo da tentativa pela fórmula do RF13; no fim, troca só se há tentativa
  sobrando, candidato no cache e ao menos 120 s de janela; sem troca possível, a tentativa
  atual continua até o limite dela; cancela a anterior antes de comprar a nova; se a nova
  compra falhar, cancela o pedido e libera.
- **Motivo:** não jogar fora um número que ainda pode receber código quando não há
  alternativa; não pagar dois números ao mesmo tempo. Descartado: comprar o novo antes de
  cancelar (dois números ativos), trocar sempre (pode terminar sem número).

### ADR-005 — Cancelamento do cliente consulta o provedor primeiro (atende: RF19, RF20)
- **Decisão:** cancelar no provedor fora de transação; `CODIGO_JA_RECEBIDO` vira código
  registrado e 409; `CANCELAMENTO_PENDENTE` (erro ou recusa temporária) não impede liberar
  o cliente, e a 005 repete o cancelamento em segundo plano.
- **Motivo:** RF-PED-07: código entregue é venda; o cliente nunca fica preso por falha do
  fornecedor. Descartado: liberar antes de falar com o provedor (código poderia chegar
  depois da liberação).
- **Consequências:** se o fornecedor cobrar um número que não conseguimos cancelar, o
  prejuízo é da Cronn e aparece no painel da 005.

### ADR-006 — Código fica disponível até o fim da janela; captura no primeiro código (atende: RF10, RF11, RF17, RF21)
- **Decisão:** primeiro código captura; o pedido fica `CODIGO_RECEBIDO` até o fim da janela
  para permitir novo SMS grátis (DP-03); no fim, `CONCLUIDO`.
- **Motivo:** DP-03 e RF-PED-07 juntos. Descartado: concluir na hora do código (impediria
  novo SMS), cobrar novo SMS (contraria DP-03).

### ADR-007 — Ponto de extensão WABA por porta com adaptador padrão desativado (atende: RF27)
- **Contexto:** a 007 pede que a 006 chame `PrepararAtivacaoWaba` na transação do pedido e
  que erro de validação desfaça a criação sem reserva.
- **Decisão:** porta `AtivacaoWabaPorta` no módulo `pedidos`, chamada na transação 1 depois
  de gravar o pedido; adaptador padrão recusa com `PEDIDO_ATIVACAO_WABA_INDISPONIVEL`; a
  007 liga o adaptador dela. A 007 acompanha o pedido pelos eventos `pedido.*` e por
  `ConsultarPedidoInterno`.
- **Motivo:** `pedidos` não depende de `meta`; a transação garante tudo ou nada.
  Descartado: `pedidos` importar `meta` (dependência invertida).

### ADR-008 — Varredura como rede de segurança dos eventos em processo (atende: RF31)
- **Contexto:** o barramento da 001 entrega em processo, sem garantia após queda.
- **Decisão:** a cada 60 s, a varredura resolve pedidos `CRIADO` parados, códigos não
  aplicados e janelas vencidas sem job; tudo idempotente (bloqueio do pedido, operações
  de carteira repetíveis).
- **Motivo:** nenhum pedido fica preso nem cobrado errado depois de queda. Descartado:
  outbox transacional (mais infraestrutura para o volume atual).

### ADR-009 — Notificações só para pedidos criados pelo app (atende: RF26)
- **Decisão:** pedidos da API pública não geram notificação no app (o integrador recebe
  webhook, spec 009).
- **Motivo:** evita inundar o Admin dono da chave com notificações de integrações.
  Descartado: notificar sempre.

### ADR-010 — Estorno manual não muda o status do pedido (atende: RF29)
- **Decisão:** o pedido guarda valor e horário do estorno e ganha `ESTORNADO` na linha do
  tempo; o status continua (`CONCLUIDO` ou `CODIGO_RECEBIDO`).
- **Motivo:** o status descreve o ciclo do número; o estorno é ajuste financeiro.
  Descartado: status `ESTORNADO` (quebraria filtros e a máquina de estados).

### ADR-011 — Preço congelado no pedido; tabela por nível (atende: RF01, RF28)
- **Decisão:** `precos_niveis` com uma linha por nível; o pedido grava `preco_centavos` na
  criação; mudar o preço não afeta pedidos existentes.
- **Motivo:** DP-01 e consistência da reserva. Descartado: preço por organização (fora do
  PRD).

### ADR-012 — Bloqueio e contagem com `$queryRaw` (atende: RF06, RNF03; implementação)
- **Decisão:** `SELECT id FROM pedidos WHERE id = $1::uuid FOR UPDATE` e a contagem dos
  pedidos em andamento (`count(*)` com `status IN ('CRIADO','AGUARDANDO_CODIGO')`) usam
  `$queryRaw` parametrizado no repositório, não TypedSQL.
- **Motivo:** mesmo caminho da ADR-012 da 003 e da ADR-013 da 004; o TypedSQL precisa de banco
  para gerar e as consultas têm uma linha. Descartado: TypedSQL (passo de geração a mais sem
  ganho).

### ADR-013 — Varredura por prazo vencido, sem listar jobs do BullMQ (atende: RF31; implementação)
- **Decisão:** a varredura trata como perdido o pedido `CRIADO` há mais de 30 s
  (`CRIADO_PARADO_SEGUNDOS`) e o prazo de tentativa ou de janela vencido há mais de 30 s
  (`MARGEM_JOB_SEGUNDOS`), em lotes de 200 (`LOTE_VARREDURA`); cada ação usa o mesmo caso de
  uso do job (bloqueio do pedido, idempotente).
- **Motivo:** um job vivo dispara no prazo; passado o prazo com folga, ele se perdeu. Consulta
  simples por índice (`pedidos_status_janela_idx`). Descartado: conferir os jobs no Redis
  pedido a pedido como na ADR-005.7 (uma chamada por pedido e acoplamento à fila).

### ADR-014 — Prazo estendido com job próprio; job adiantado é ignorado (atende: RF15; implementação)
- **Decisão:** quando não há troca possível, o novo prazo da tentativa ganha um job com id
  `fim-tentativa-<pedido>-<ordem>-final`; um `fim-tentativa` vindo do job antes de
  `tentativaPrazoEm` responde `IGNORADO`. Ids de job sem `:` (`expirar-pedido-<id>`).
- **Motivo:** o BullMQ descarta um job com o mesmo id de um job ainda ativo (o que agenda a
  extensão); o prazo gravado no pedido é a verdade. Descartado: remover e recriar o job no
  meio da execução dele.

### ADR-015 — Nomes dos eventos da 005 repetidos como constantes locais (atende: RF10, RF18; implementação)
- **Decisão:** o ouvinte em `pedidos/infraestrutura/eventos` declara
  `provedores.codigo_recebido` e `provedores.tentativa_encerrada` e o formato do evento
  localmente; um teste confere os nomes. Erro no ouvinte é logado e não relançado (a varredura
  repete).
- **Motivo:** o ESLint de fronteiras proíbe a infraestrutura de um módulo importar o domínio
  de outro, onde a 005 define os eventos. Descartado: mover os eventos da 005 para
  `aplicacao` (mexe em módulo pronto sem pedido).

### ADR-016 — Seed local de preços só cria o que falta (atende: plano, passo 11)
- **Decisão:** `PrecosLocaisSemeador` faz `upsert` por nível com `update: {}`: Bronze 900,
  Silver 1 300, Gold 1 900; roda por último no `seed:local`. Produção não tem seed de preço:
  todo nível fica indisponível até o Super Admin definir o preço (spec 010).
- **Motivo:** repetir o seed não desfaz preço ajustado à mão no ambiente local.

### ADR-017 — Migração sem banco e o que ficou sem validação (atende: plano, passos 2, 12 e 13)
- **Contexto:** o Docker ficou desligado durante a execução, por decisão do Gabriel.
- **Decisão:** `20261204133029_pedidos` gerada com `prisma migrate diff` entre o schema
  anterior e o novo, com a FK `tentativas_pedido_id_fkey`, os `CHECK`s de preço e estorno e
  os índices parciais `pedidos_em_andamento_idx` e `pedidos_codigo_recebido_idx`
  acrescentados à mão. O teste `pedidos.integracao.spec.ts` (captura única, cancelamento,
  expiração, sem número, RNF03 com 40 criações simultâneas, listagem, RF30 e o `CHECK` do
  preço) foi escrito e **não executado**. Também sem validação real: repositórios
  `.prisma.ts`, agendador `.redis.ts`, o SQL da migração, o seed e a API no ar; RNF01, RNF02 e
  RNF04 não medidos. Validado: `pnpm check` (unitários, 100% em domínio e aplicação de
  `pedidos`), injeção de dependências do `AppModulo` e `pnpm openapi:exportar`, sem campo de
  fornecedor ou custo nos contratos (RNF05).
- **Consequências:** quando o Docker voltar, rodar `pnpm prisma:migrar` (não deve haver
  diferença), `pnpm test:integration` e `pnpm seed:local`, e marcar os critérios de aceitação
  de integração.

## Riscos e trade-offs

- Queda entre a compra e a transação 2 → a varredura anexa a tentativa com número (ou
  cancela e libera) em até 60 s.
- Cancelamento recusado pelo fornecedor (limite diário da ChipSMS) → cliente liberado;
  custo entra no prejuízo do provedor.
- Corrida entre código e expiração → transação bloqueia o pedido e reconfere; cancelamento
  no provedor devolve `CODIGO_JA_RECEBIDO` quando o código chegou primeiro.
- Código de tentativa antiga depois da troca é ignorado → o número antigo já foi cancelado;
  o app mostra só o número atual.
- Preço abaixo do custo de todos os provedores deixa o nível indisponível (ADR-004 da 005)
  → o painel (010) mostra o custo de cada provedor.

## Critérios de aceitação

Unitários (Jest; portas e relógio falsos) e de integração (Testcontainers com PostgreSQL e
Redis; provedor Simulado e servidores HTTP falsos da 005; carteira real da 004).

- [ ] (RF01) `GET /v1/precos` com preços Bronze 900 e Silver 1 300 e Gold sem preço DEVE
  trazer `GOLD.precoCentavos: null` e `disponivel: false`, e o texto do aviso. (integração)
- [ ] (RF02) Com o único provedor custando 1 000, Bronze a 900 DEVE sair indisponível.
  (integração)
- [ ] (RF03) Pedido Silver com saldo 5 000 DEVE responder 201 com `AGUARDANDO_CODIGO`,
  número E.164, `tentativasMaximas: 2`, linha do tempo com `CRIADO`, `NUMERO_OBTIDO`,
  `AGUARDANDO_CODIGO`; a carteira DEVE ter disponível 3 700 e reservado 1 300; repetir com a
  mesma `Idempotency-Key` DEVE devolver o mesmo pedido. (integração)
- [ ] (RF04) Nível sem preço DEVE dar 422 `PEDIDO_NIVEL_INDISPONIVEL`; sem provedor no
  cache DEVE dar 503 `PEDIDO_SEM_NUMERO_DISPONIVEL` sem linha em `pedidos` nem lançamento.
  (integração)
- [ ] (RF05) Saldo 1 000 e Silver 1 300 DEVE dar 422 `CARTEIRA_SALDO_INSUFICIENTE` com
  `faltaCentavos: 300` e nenhum pedido. (integração)
- [ ] (RF06, RNF03) 40 criações simultâneas com 25 em andamento: 5 sucessos e 35
  `PEDIDO_LIMITE_EM_ANDAMENTO`; reservado final = 30 × preço. (integração)
- [ ] (RF07) `aceiteVendaConcluida: false` ou ausente DEVE dar 400 com
  `erros[0].campo = "aceiteVendaConcluida"`. (integração)
- [ ] (RF08) Simulado com `SEM_NUMERO` depois do cache dizer disponível DEVE dar 201 com
  `CANCELADO`, `motivoCancelamento: "SEM_NUMERO_DISPONIVEL"` e lançamentos RESERVA e
  LIBERACAO. (integração)
- [ ] (RF09) O evento `pedido.numero_obtido` DEVE levar `numeroTelefone` e
  `ordemTentativa: 1` e NÃO DEVE levar nome ou custo de provedor. (integração)
- [ ] (RF10) Código do Simulado DEVE levar o pedido a `CODIGO_RECEBIDO` com `CAPTURA` de
  1 300, SSE `pedido.atualizado` e notificação para o criador sem o código no texto; o
  mesmo evento entregue duas vezes NÃO DEVE gerar segunda captura. (integração)
- [ ] (RF11) Novo código diferente DEVE atualizar `codigoRecebido`, criar
  `NOVO_CODIGO_RECEBIDO` e não criar lançamento. (integração)
- [ ] (RF12) Código para pedido `EXPIRADO` NÃO DEVE criar `CAPTURA`. (integração)
- [ ] (RF13) `CalculadoraPrazos`: Gold criado às 12:00:00 com número às 12:00:02 DEVE ter
  prazo da tentativa 1 às 12:06:42; última tentativa com OnlineSim (900 s) iniciada às
  12:13:30 DEVE ir até 12:20:00. (unitário)
- [ ] (RF14) Silver com Simulado `SEM_CODIGO` e um segundo provedor falso disponível: no
  prazo da tentativa 1 (relógio falso) o sistema DEVE cancelar a tentativa 1, mostrar novo
  número com `tentativaAtual: 2` e `NOVO_NUMERO` na linha do tempo, sem novo lançamento.
  (integração)
- [ ] (RF15) Sem segundo candidato, a tentativa 1 DEVE continuar até o fim da janela; com
  candidato que falha na compra, o pedido DEVE ficar `CANCELADO`/`SEM_NUMERO_DISPONIVEL`
  com `LIBERACAO`. (integração)
- [ ] (RF16) Bronze sem código até 20 min DEVE ficar `EXPIRADO` com `LIBERACAO` de 1 300,
  `pedido.expirado` e notificação; provedor falso respondendo "código já recebido" no
  cancelamento DEVE levar a `CONCLUIDO` com `CAPTURA`. (integração)
- [ ] (RF17) Pedido `CODIGO_RECEBIDO` no fim da janela DEVE ficar `CONCLUIDO` e a 005 DEVE
  receber `ConcluirTentativa`. (integração)
- [ ] (RF18) `provedores.tentativa_encerrada` no Silver DEVE disparar a troca na hora.
  (integração)
- [ ] (RF19) Cancelar depois de `cancelavelApos` DEVE dar 200 `CANCELADO`, motivo `CLIENTE`,
  `LIBERACAO` e auditoria `pedido.cancelado`. (integração)
- [ ] (RF20) Cancelar antes DEVE dar 422 com `cancelavelApos`; cancelar `CONCLUIDO` DEVE dar
  409 `PEDIDO_CANCELAMENTO_NAO_PERMITIDO`; provedor com código DEVE dar 409
  `PEDIDO_CODIGO_JA_RECEBIDO` e o pedido ficar `CODIGO_RECEBIDO` com `CAPTURA`.
  (integração)
- [ ] (RF21) Novo SMS no Simulado DEVE registrar `NOVO_SMS_SOLICITADO` sem lançamento; repetir
  em 30 s DEVE dar 422; pedido `AGUARDANDO_CODIGO` DEVE dar 422. (integração)
- [ ] (RF22, RNF05) O esquema OpenAPI de `PedidoDetalhe` NÃO DEVE ter campos de provedor ou
  custo; a linha do tempo DEVE vir em ordem cronológica. (unitário de contrato)
- [ ] (RF23) Filtro `status=CANCELADO,EXPIRADO&nivel=SILVER&usuarioId=<id>` DEVE trazer só os
  pedidos correspondentes, do mais novo para o mais antigo. (integração)
- [ ] (RF24) Pedido de outra organização DEVE dar 404 `PEDIDO_NAO_ENCONTRADO`. (integração)
- [ ] (RF25) Cada mudança de status DEVE publicar um `pedido.atualizado` com o `id`.
  (integração)
- [ ] (RF26) Pedido com `chaveApiId` NÃO DEVE gerar notificação. (integração)
- [ ] (RF27) Sem a 007, `ativacaoWaba` DEVE dar 422 `PEDIDO_ATIVACAO_WABA_INDISPONIVEL` sem
  lançamento; com um adaptador de teste que aceita, `preparar` DEVE ser chamado com o
  `pedidoId` dentro da transação (reverter a transação desfaz o que ele gravou).
  (integração)
- [ ] (RF28) `DefinirPrecoNivel` com 50 DEVE dar 400 `PEDIDO_PRECO_INVALIDO`; com 1 500 DEVE
  valer para o próximo pedido e não mudar `preco_centavos` dos existentes. (integração)
- [ ] (RF29) Estornar pedido `CONCLUIDO` DEVE criar `ESTORNO`, preencher `estorno` no
  detalhe e manter `CONCLUIDO`; estornar `EXPIRADO` DEVE dar 409
  `PEDIDO_ESTORNO_NAO_PERMITIDO`. (integração)
- [ ] (RF30) Pedido com código de 31 dias DEVE ficar com `codigoRecebido: null` e
  `codigoApagado: true`. (integração)
- [ ] (RF31) Pedido `CRIADO` há 40 s com tentativa `AGUARDANDO_CODIGO` na 005 DEVE ser
  anexado pela varredura; sem tentativa, DEVE ser cancelado com `LIBERACAO`. (integração)
- [ ] (RNF06) Nenhum log capturado no fluxo completo DEVE conter o código do Simulado.
  (integração)

## Plano de implementação

1. Domínio: `Pedido`, `CalculadoraPrazos`, `EventoPedido`, `PrecoNivel`, erros, com 100% de
   cobertura.
2. Schema `pedidos.prisma`, índices parciais, FK de `tentativas`; migração local `pedidos`.
3. Repositórios, TypedSQL de bloqueio e contagem; portas para 004 e 005.
4. Preços: `ConsultarPrecosCasoDeUso`, `DefinirPrecoNivelCasoDeUso`, `GET /v1/precos`.
5. `CriarPedidoCasoDeUso` com as duas transações, idempotência e limite; rota.
6. Código: ouvinte de `provedores.codigo_recebido`, captura, eventos, SSE, notificação.
7. Filas `pedidos-ciclo` e `pedidos-manutencao`: fim de tentativa (troca), expiração,
   varredura, limpeza.
8. Cancelamento e novo SMS; rotas.
9. Listagem, detalhe, linha do tempo.
10. `AtivacaoWabaPorta` com `AtivacaoWabaDesativada`; `ConsultarPedidoInterno`;
    `EstornarPedidoCasoDeUso`; `ListarPedidosPlataformaCasoDeUso`.
11. Variáveis no esquema Zod e exemplo de ambiente; seed de preços local.
12. Teste de ponta a ponta com o Simulado (criar, código, novo SMS, fim da janela) e com
    servidores falsos (troca no Silver).
13. `pnpm openapi:exportar`, `pnpm check`, `pnpm test:integration`; propagar ADRs ao
    `.spec/prd.md`.

## Skills relacionadas

- `.agents/skills/carteira-financeiro/` — reserva, captura, liberação, venda concluída.
- `.agents/skills/provedores-roteamento/` — tentativas, troca, cancelamento mínimo.
- `.agents/skills/filas-tarefas/` — jobs atrasados, varredura, `jobId` determinístico.
- `.agents/skills/database/` — bloqueio de linha, índices parciais, transações curtas.
- `.agents/skills/api-publica-webhooks/` — idempotência e eventos consumidos pela 009.
- `.agents/skills/logs-erros/` — `PEDIDO_*`, mensagens simples, redação do código.
- `.agents/skills/tecnologias/nestjs/`, `tecnologias/prisma/`, `tecnologias/bullmq/`,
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
