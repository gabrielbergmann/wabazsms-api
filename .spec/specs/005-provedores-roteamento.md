# Spec 005 — Provedores de números e roteamento

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`). Escrita sem rodada de perguntas, por ordem do Gabriel (02/12/2026):
> as lacunas foram decididas pela recomendação técnica e estão registradas como ADR.

| Campo | Valor |
|-------|-------|
| ID | 005 |
| Slug | `provedores-roteamento` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-03 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Integrar os fornecedores de números (sms24h, SVN, ChipSMS, OnlineSim e um provedor
Simulado para o ambiente local) atrás de uma interface única, escolher o provedor de cada
tentativa pela estratégia do nível (Bronze, Silver, Gold), receber o código por webhook ou
consulta periódica, medir a taxa de entrega e proteger o roteamento contra provedores com
falha ou sem saldo, para que o módulo de pedidos (006) entregue o número em até 10 s
(RNF-02) sem conhecer nenhum fornecedor (RF-ROT-01 a RF-ROT-11, RNF-05, RNF-07, DP-02,
DP-16, DP-20, DP-22).

## Contexto

A fundação (001) entrega `Dinheiro` (com moeda), `Cifrador` AES-256-GCM, `GerenciadorTransacao`,
`PublicadorEventos`, `RegistradorAuditoria`, filas BullMQ com Job Schedulers, Redis,
redação de logs (inclusive query string) e o padrão de recusa de simulados em produção. A
003 entrega as permissões `plataforma:*` e `CriarNotificacaoCasoDeUso`.

Os guias de integração (`../wabazsms-docs/guias/integracoes/sms24h.md`,
`sms-verification-number.md`, `chipsms.md`, `onlinesim.md`, `provedores-comparativo.md`)
descrevem endpoints, estados e limites. Resumo usado aqui:

| Provedor | Protocolo | Moeda | Código | Novo SMS | Premium | Cancelamento mínimo | Janela |
|---|---|---|---|---|---|---|---|
| sms24h (`SMS24H`) | sms-activate (`handler_api.php`, chave na URL, `country=73`, `service=wa`) | BRL | consulta `getStatus` | `setStatus 3` | não | 120 s (configurável) | 20 min |
| SVN (`SVN`) | sms-activate (`lang=en`, `getNumberV2` em JSON, `maxPrice`) | USD | consulta `getStatus` | `setStatus 3` (custa 10%) | não | 120 s (`CANNOT_BEFORE_2_MIN`) | 20 min |
| ChipSMS (`CHIPSMS`) | REST com `Bearer`, `POST /compras` com `Idempotency-Key` | BRL | webhook assinado (HMAC-SHA256) + consulta | não | `chipPremium` | 180 s (e limite diário) | configurável |
| OnlineSim (`ONLINESIM`) | `*.php` com `Bearer` (`getNum`, `getState`, `setOperationOk`) | USD | webhook sem assinatura + consulta | não | não | 300 s (WhatsApp) | 15 min |
| Simulado (`SIMULADO`) | em memória/Redis, só local (DP-16) | BRL | consulta | sim | sim | 30 s | 20 min |

O roteamento pertence a esta spec; o ciclo do pedido (reserva, janela, troca, captura)
pertence à 006, que chama os casos de uso exportados daqui. As rotas do painel do Super
Admin (configurar, ativar, priorizar, cotação, saldo, tentativas) ficam na spec 010; os
casos de uso ficam aqui.

## Escopo

**Dentro do escopo**
- Módulo `provedores`: porta `ProvedorNumerosPorta`; adaptadores `SmsActivateAdaptador`
  (instâncias sms24h e SVN), `ChipSmsAdaptador`, `OnlineSimAdaptador`, `SimuladoAdaptador`;
  registro de adaptadores a partir da tabela `provedores`.
- Credenciais e segredos de webhook cifrados no banco (RNF-05).
- Cache de oferta (preço, disponibilidade, opção premium) por provedor, 60 s (DP-22), com
  custo em reais pela cotação vigente (RF-ROT-02, DP-20).
- Cotação do dólar informada pelo Super Admin, com valor inicial por variável de ambiente
  e aviso de desatualização (DP-20).
- Estratégias Bronze, Silver e Gold (RF-ROT-03 a 05, DP-02) e o caso de uso
  `SolicitarNumeroCasoDeUso` com orçamento de tempo.
- Tabela `tentativas` com o resultado de cada tentativa e a taxa de entrega dos últimos 7
  dias (RF-ROT-06, DP-22).
- Recebimento do código: webhook da ChipSMS (assinado), webhook da OnlineSim (token na
  URL + confirmação na API) e consulta periódica (RF-ROT-07, RF-ROT-08).
- Cancelamento, conclusão e novo SMS no provedor, respeitando os tempos mínimos.
- Retirada temporária por 5 falhas seguidas ou sem saldo, por 15 min (RF-ROT-09, DP-22).
- Consulta de saldo e alerta abaixo de R$ 100,00 (RF-ROT-10).
- Casos de uso de administração (RF-ROT-11, RF-ADM-01, RF-ADM-06) sem rotas.
- Apagar código e texto do SMS das tentativas após 30 dias (RF-PED-13).
- Habilitar `rawBody` na aplicação (necessário para a assinatura da ChipSMS; a 007
  reaproveita).

**Fora do escopo**
- Pedido, reserva, janela do pedido, preço de venda e eventos de pedido (spec 006).
- Rotas e telas do painel (spec 010).
- Escolha de DDD ou operadora pelo cliente (o PRD não prevê; compra com `operator=any`).
- Outros países e serviços (ADR-013 do produto: só WhatsApp e só Brasil).
- Renovação de número (`POST /compras/:id/renovar` da ChipSMS) e números fixos.
- Configurar a URL de webhook no painel de cada fornecedor e as credenciais reais (tarefa
  do Gabriel; nenhum agente chama provedor real).
- Liberar a OnlineSim em produção: ela nasce desativada até o Gabriel confirmar a política
  de reembolso com o fornecedor (PRD, Riscos).

## Histórias de usuário

- **HU01** — Como módulo de pedidos, quero pedir um número para um nível e receber número,
  prazos e capacidades em até 10 s, sem saber qual fornecedor atendeu.
- **HU02** — Como módulo de pedidos, quero ser avisado quando o código chegar, pedir novo
  SMS, cancelar e concluir a tentativa, para conduzir o pedido.
- **HU03** — Como Super Admin, quero cadastrar credenciais, ativar, desativar e priorizar
  provedores e ver saldo, taxa de entrega e prejuízo de cada um.
- **HU04** — Como Super Admin, quero informar a cotação do dólar e ser avisado quando ela
  estiver velha, para os custos em dólar ficarem corretos.
- **HU05** — Como Super Admin, quero ser avisado quando o saldo de um provedor ficar baixo
  ou ele sair do roteamento, para recarregar ou investigar.
- **HU06** — Como dono da plataforma, quero que o provedor que falha ou fica sem saldo saia
  do roteamento sozinho, para não perder vendas.
- **HU07** — Como desenvolvedor, quero um provedor Simulado no ambiente local que entrega
  um código depois de alguns segundos, para testar o fluxo completo sem gastar dinheiro.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Módulo `pedidos` (006) | Chama solicitar número, cancelar, concluir, novo SMS; ouve eventos. |
| Super Admin | Configura provedores e cotação (rotas na 010); recebe alertas. |
| Suporte | Consulta provedores e tentativas (leitura, 010). |
| Fornecedores | sms24h, SVN, ChipSMS, OnlineSim (APIs externas). |
| Job Schedulers e workers | Atualizam ofertas e saldo, consultam códigos, limpam dados. |

## Requisitos Funcionais (EARS)

Interface e adaptadores

- **RF01** (HU01, HU02) — O sistema DEVE falar com cada fornecedor só pela porta
  `ProvedorNumerosPorta`, com estados internos, e NÃO DEVE deixar código, status ou nome de
  campo do fornecedor sair do adaptador. [RF-ROT-01] _(ubíquo)_
- **RF02** (HU01) — SE o fornecedor responder algo que o adaptador não reconhece, ENTÃO o
  sistema DEVE tratar como erro de integração `RESPOSTA_DESCONHECIDA`, registrar o log sem
  credencial e nunca como sucesso. _(indesejado)_
- **RF03** (HU03) — O sistema DEVE guardar credencial e segredo de webhook de cada provedor
  cifrados com AES-256-GCM, nunca devolvê-los em resposta nem em log. [RNF-05] _(ubíquo)_
- **RF04** (HU07) — ONDE o ambiente não for produção, o sistema DEVE oferecer o provedor
  `SIMULADO`, que entrega número na hora e código depois de
  `PROVEDOR_SIMULADO_ATRASO_CODIGO_SEGUNDOS`; SE `NODE_ENV=production`, ENTÃO o sistema
  DEVE recusar ativá-lo (422 `PROVEDORES_SIMULADO_EM_PRODUCAO`) e não registrá-lo no
  roteamento. [DP-16] _(opcional/indesejado)_

Oferta, cotação e taxa de entrega

- **RF05** (HU01) — O sistema DEVE atualizar, a cada 30 s, a oferta de cada provedor ativo
  (disponibilidade, quantidade, custo, custo premium) num cache de 60 s, com o custo em
  reais calculado pela cotação vigente e a cotação usada guardada junto. [RF-ROT-02]
  _(ubíquo)_
- **RF06** (HU01) — O roteador DEVE decidir só pelo cache e NÃO DEVE chamar o fornecedor
  para escolher; provedor sem oferta no cache conta como indisponível. [RF-ROT-02]
  _(ubíquo)_
- **RF07** (HU04) — QUANDO o Super Admin registrar uma cotação (valor com até 6 casas entre
  1 e 20 e data), o sistema DEVE torná-la vigente e auditar; SE não houver cotação
  registrada, ENTÃO DEVE usar `COTACAO_DOLAR_INICIAL`; SE a vigente tiver mais de 7 dias,
  ENTÃO DEVE marcá-la como desatualizada na consulta. [DP-20] _(evento/indesejado)_
- **RF08** (HU01) — O sistema DEVE calcular a taxa de entrega de cada provedor pelos últimos
  7 dias de tentativas que obtiveram número e terminaram, excluindo cancelamentos pedidos
  pelo cliente; com menos de 20 tentativas na amostra, DEVE usar a taxa declarada pelo
  fornecedor, se houver, ou 50%. [RF-ROT-06, DP-22] (ADR-006) _(ubíquo)_

Roteamento

- **RF09** (HU01) — QUANDO o pedido pedir número no nível Bronze ou Silver, o sistema DEVE
  escolher entre os provedores ativos, não retirados, disponíveis e ainda não usados com
  número neste pedido, o de menor custo em reais (empate: menor prioridade). [RF-ROT-03,
  RF-ROT-04] _(evento)_
- **RF10** (HU01) — QUANDO o pedido pedir número no nível Gold, o sistema DEVE escolher o
  de maior taxa de entrega (empate: menor custo, depois prioridade) e comprar a opção
  premium quando o provedor oferecer. [RF-ROT-05] _(evento)_
- **RF11** (HU01) — O sistema NÃO DEVE escolher provedor cujo custo em reais (com premium,
  quando usado) seja maior que o preço de venda do pedido. (ADR-004) _(ubíquo)_
- **RF12** (HU01) — SE a compra for recusada (sem número, sem saldo, erro), ENTÃO o sistema
  DEVE registrar a tentativa como `FALHOU` e tentar o próximo candidato da mesma estratégia
  dentro do orçamento de tempo, sem contar como tentativa do pedido; SE não houver
  candidato ou o orçamento acabar, ENTÃO DEVE responder `PROVEDORES_SEM_NUMERO_DISPONIVEL`.
  (ADR-003) _(indesejado)_
- **RF13** (HU01) — QUANDO a compra der certo, o sistema DEVE gravar a tentativa
  `AGUARDANDO_CODIGO` com provedor, referência externa, número em E.164, operadora, custo na
  moeda do provedor, custo em reais, cotação, prazo e horário de liberação do cancelamento,
  e devolver ao pedido número, prazos e capacidades, sem o nome do provedor. [RF-ROT-06]
  _(evento)_
- **RF14** (HU01) — SE a chamada de compra estourar o tempo limite sem resposta, ENTÃO o
  sistema DEVE marcar a tentativa como `INCERTA`, contar falha para o provedor e seguir
  para o próximo candidato; na ChipSMS, DEVE repetir uma vez com a mesma `Idempotency-Key`
  antes disso. (ADR-003) _(indesejado)_

Código

- **RF15** (HU02) — QUANDO o webhook da ChipSMS chegar, o sistema DEVE validar
  `X-ChipSMS-Signature` (HMAC-SHA256 de `timestamp + "." + corpo bruto`) em tempo constante,
  recusar diferença de horário acima de 300 s e entrega repetida (`X-ChipSMS-Delivery`), e
  enfileirar a consulta da tentativa; assinatura inválida DEVE receber 401
  `PROVEDORES_WEBHOOK_ASSINATURA_INVALIDA`. [RF-ROT-07, RNF-07] _(evento/indesejado)_
- **RF16** (HU02) — QUANDO o webhook da OnlineSim chegar com o token secreto da URL, o
  sistema DEVE tratá-lo só como aviso e enfileirar a consulta `getState` da operação antes
  de usar qualquer código; token errado DEVE receber 404
  `PROVEDORES_WEBHOOK_TOKEN_INVALIDO`. [RF-ROT-08] _(evento/indesejado)_
- **RF17** (HU02) — ENQUANTO a tentativa estiver aguardando código (ou aguardando um novo
  SMS pedido) e dentro do prazo, o sistema DEVE consultar o estado no fornecedor no
  intervalo configurado do provedor. [RF-ROT-07] _(estado)_
- **RF18** (HU02) — QUANDO a consulta trouxer um código diferente do já registrado, o
  sistema DEVE gravar código, texto do SMS e horário (o primeiro horário fica como
  `codigo_recebido_em`), mudar a tentativa para `CODIGO_RECEBIDO` e publicar
  `provedores.codigo_recebido`; código igual ao registrado NÃO DEVE gerar novo evento.
  [RF-ROT-06, RF-ROT-07] _(evento)_
- **RF19** (HU02) — QUANDO o fornecedor encerrar a tentativa por conta própria (cancelada
  ou vencida no provedor) sem código, o sistema DEVE marcá-la `CANCELADA` com motivo
  `PROVEDOR` e publicar `provedores.tentativa_encerrada`. _(evento)_

Ciclo da tentativa

- **RF20** (HU02) — QUANDO o pedido cancelar uma tentativa, o sistema DEVE pedir o
  cancelamento ao fornecedor e devolver `CANCELADA`; SE o fornecedor disser que ainda não
  pode, ou falhar, ENTÃO DEVE marcar `CANCELAMENTO_PENDENTE` e repetir em segundo plano; SE
  o fornecedor disser que o código já chegou, ENTÃO DEVE registrar o código (RF18) e
  devolver `CODIGO_JA_RECEBIDO`. _(evento/indesejado)_
- **RF21** (HU02) — QUANDO o pedido concluir uma tentativa com código, o sistema DEVE
  concluir a operação no fornecedor quando o protocolo tiver essa chamada e marcar
  `CONCLUIDA`; falha DEVE ser repetida em segundo plano sem afetar o pedido. _(evento)_
- **RF22** (HU02) — QUANDO o pedido pedir novo SMS numa tentativa `CODIGO_RECEBIDO` de
  provedor que suporta, dentro do prazo, o sistema DEVE pedir ao fornecedor, registrar o
  horário e o custo adicional estimado e retomar a consulta; SE o provedor não suportar,
  ENTÃO DEVE responder `PROVEDORES_NOVO_SMS_INDISPONIVEL`. [RF-PED-09, DP-03]
  _(evento/indesejado)_

Saúde dos provedores

- **RF23** (HU06) — SE um provedor acumular 5 falhas seguidas (erro de integração, compra
  recusada ou tempo esgotado), ENTÃO o sistema DEVE retirá-lo do roteamento por 15 min;
  SE responder sem saldo ou credencial inválida, ENTÃO DEVE retirá-lo na hora por 15 min e
  notificar os Super Admins (`provedores.retirado`); uma chamada bem-sucedida zera as
  falhas. [RF-ROT-09, DP-22] _(indesejado)_
- **RF24** (HU05) — O sistema DEVE consultar o saldo de cada provedor ativo a cada 10 min e,
  QUANDO o saldo em reais cruzar para baixo de R$ 100,00, notificar os Super Admins uma
  vez (`provedores.saldo_baixo`), rearmando o alerta quando o saldo voltar a ficar acima.
  [RF-ROT-10] _(evento)_

Administração (casos de uso; rotas na 010)

- **RF25** (HU03) — QUANDO o Super Admin configurar um provedor (credencial, segredo de
  webhook, configuração), o sistema DEVE validar a configuração pelo esquema do protocolo,
  cifrar os segredos e auditar sem segredo; SE inválida, ENTÃO 400
  `PROVEDORES_CONFIGURACAO_INVALIDA`. [RF-ROT-11, RF-ADM-01] _(evento/indesejado)_
- **RF26** (HU03) — QUANDO o Super Admin ativar, desativar ou mudar a prioridade de um
  provedor, o sistema DEVE gravar, auditar e refletir no roteamento em até 60 s; SE ativar
  sem credencial (exceto `SIMULADO`), ENTÃO 422 `PROVEDORES_CREDENCIAL_AUSENTE`.
  [RF-ROT-11] _(evento/indesejado)_
- **RF27** (HU03) — O sistema DEVE devolver, por provedor: ativo, prioridade, credencial
  configurada (sim/não), retirada (até quando e motivo), saldo e moeda com o horário da
  leitura, oferta em cache, taxa de entrega e o resumo de 7 dias (tentativas, sucesso, custo
  das tentativas sem código). [RF-ROT-11, RF-ADM-06] _(ubíquo)_
- **RF28** (HU03) — QUANDO o Super Admin gerar o token do webhook da OnlineSim, o sistema
  DEVE guardar só o hash e devolver a URL completa uma única vez; o token anterior DEVE
  deixar de valer. [RF-ROT-08] _(evento)_
- **RF29** (HU03) — O sistema DEVE devolver o custo total em reais das tentativas de uma
  lista de pedidos, para o cálculo de margem. [RF-ADM-06] _(ubíquo)_

Retenção

- **RF30** (HU02) — O sistema DEVE apagar, uma vez por dia, o código e o texto do SMS das
  tentativas com código recebido há mais de 30 dias, mantendo os demais dados. [RF-PED-13]
  _(ubíquo)_

## Requisitos Não-Funcionais

- **RNF01** — Decisão do roteador (leitura do cache + estratégia) com P95 ≤ 20 ms
  (Redis local, 5 provedores).
- **RNF02** — `SolicitarNumeroCasoDeUso` respeita o orçamento recebido (padrão 10 s,
  RNF-02 do produto): nenhuma chamada de compra começa depois do prazo e cada compra tem
  tempo limite de `PROVEDORES_COMPRA_TIMEOUT_MS` (5 s).
- **RNF03** — Nenhuma URL com `api_key`, cabeçalho `Authorization`, token do webhook da
  OnlineSim no caminho, código recebido ou texto do SMS em log (teste com captura de log).
- **RNF04** — Consultas periódicas respeitam os limites dos fornecedores: OnlineSim no
  máximo 200 chamadas/min somadas (limitador Redis por provedor), SVN 150 req/s.
- **RNF05** — Do webhook da ChipSMS válido ao evento `provedores.codigo_recebido`: P95 ≤
  2 s local (servidor falso).
- **RNF06** — Cobertura ≥ 80%; 100% nas estratégias, no cálculo de custo em reais e no
  mapeamento de estados de cada adaptador.

## Design técnico

### Módulos e camadas

`src/modulos/provedores/`:

- `dominio/`: `CodigoProvedor` (`SMS24H`, `SVN`, `CHIPSMS`, `ONLINESIM`, `SIMULADO`),
  `Provedor` (ativo, prioridade, retirada, falhas, saldo, alerta), `Tentativa` (máquina de
  estados abaixo), `OfertaProvedor`, `CotacaoDolar` (valor em micro-unidades `bigint`),
  `ConversorMoeda` (USD → BRL), `TaxaEntrega`, estratégias `EstrategiaBronze`,
  `EstrategiaSilver`, `EstrategiaGold` (interface `EstrategiaRoteamento`), erros
  `PROVEDORES_*`, `ErroProvedor` (categoria e se é temporário).
- `aplicacao/casos-de-uso/`:
  - Exportados para a 006: `SolicitarNumeroCasoDeUso`, `CancelarTentativaCasoDeUso`,
    `ConcluirTentativaCasoDeUso`, `PedirNovoSmsCasoDeUso`, `ConsultarTentativaCasoDeUso`,
    `ConsultarDisponibilidadeNiveisCasoDeUso`, `ListarTentativasDoPedidoCasoDeUso`.
  - Exportados para a 010: `ConfigurarProvedorCasoDeUso`, `AtivarProvedorCasoDeUso`,
    `DesativarProvedorCasoDeUso`, `DefinirPrioridadeProvedorCasoDeUso`,
    `ListarProvedoresCasoDeUso`, `RegistrarCotacaoDolarCasoDeUso`,
    `ConsultarCotacaoVigenteCasoDeUso`, `GerarTokenWebhookOnlineSimCasoDeUso`,
    `ListarTentativasCasoDeUso` (filtros), `ConsultarCustosPorPedidosCasoDeUso`.
  - Internos: `AtualizarOfertasCasoDeUso`, `AtualizarSaldosCasoDeUso`,
    `ConsultarEstadoTentativaCasoDeUso`, `RegistrarCodigoCasoDeUso`,
    `ReceberWebhookChipSmsCasoDeUso`, `ReceberWebhookOnlineSimCasoDeUso`,
    `RegistrarFalhaProvedorCasoDeUso`, `VarrerTentativasCasoDeUso`,
    `LimparCodigosAntigosCasoDeUso`.
- `aplicacao/portas/`: `ProvedorNumerosPorta`, `RegistroProvedoresPorta` (devolve o
  adaptador de um código), `ProvedorRepositorio`, `TentativaRepositorio`,
  `CotacaoRepositorio`, `CacheOfertasPorta` (Redis), `DeduplicadorWebhookPorta` (Redis),
  `LimitadorProvedorPorta` (Redis), `NotificadorPorta` (003), `RelogioPorta`/fundação.
- `infraestrutura/`: adaptadores HTTP (`fetch` nativo, `AbortSignal.timeout`, Zod em toda
  resposta), `RegistroProvedores` (monta adaptadores a partir das linhas de `provedores`,
  decifra a credencial e recarrega quando a configuração muda), repositórios Prisma,
  cache e deduplicador Redis, processadores BullMQ, validador de assinatura ChipSMS.
- `apresentacao/`: `WebhooksProvedoresControlador` (`/v1/webhooks/provedores/*`, `@Publica`,
  sem cookie e, portanto, fora da guarda de `Origin`).

### Porta `ProvedorNumerosPorta`

| Operação | Entrada | Saída |
|---|---|---|
| `capacidades()` | — | `{ suportaNovoSms, suportaPremium, recebeWebhook, cancelamentoMinimoSegundos, janelaMaximaSegundos, intervaloConsultaSegundos, moeda }` |
| `consultarOferta()` | — | `{ disponivel, quantidade \| null, custo: Dinheiro, custoPremium: Dinheiro \| null, taxaDeclarada: number \| null }` |
| `comprarNumero` | `{ idTentativa, premium, custoMaximo: Dinheiro \| null }` | `{ referenciaExterna, numeroTelefone (E.164), operadora \| null, custo: Dinheiro \| null }` |
| `consultarEstado` | `referenciaExterna` | `{ tipo: 'AGUARDANDO_CODIGO' } \| { tipo: 'CODIGO_RECEBIDO', codigo, textoSms \| null } \| { tipo: 'ENCERRADA_PELO_PROVEDOR' } \| { tipo: 'CONCLUIDA' }` |
| `pedirNovoSms` | `referenciaExterna` | `void` |
| `concluir` | `referenciaExterna` | `void` (sem chamada na ChipSMS) |
| `cancelar` | `referenciaExterna` | `'CANCELADA' \| 'AINDA_NAO_PERMITIDO' \| 'CODIGO_JA_RECEBIDO'` |
| `consultarSaldo` | — | `Dinheiro` (moeda do provedor) |

Erros: `ErroProvedor` com `categoria` `SEM_NUMERO`, `SEM_SALDO`, `CREDENCIAL_INVALIDA`,
`LIMITE`, `INDISPONIVEL` (5xx, rede, tempo esgotado), `RESPOSTA_DESCONHECIDA`, e
`temporario: boolean`.

Mapeamento por adaptador (tabelas completas nos guias; um único lugar por adaptador):

- `SmsActivateAdaptador` (sms24h e SVN, por configuração `{ urlBase, servico: "wa", pais:
  73, lang?, compraJson: boolean, parametrosFixos }`): `getPrices` + `getNumbersStatus`
  (sms24h) ou `getPrices` + estatística de entrega (SVN) → oferta; `getNumber`/`getNumberV2`
  (com `maxPrice` no SVN) → compra; `getStatus` → `STATUS_WAIT_CODE` = aguardando,
  `STATUS_OK:<c>` e `STATUS_WAIT_RETRY:<c>` = código, `STATUS_CANCEL` = encerrada;
  `setStatus 3/6/8` → novo SMS/concluir/cancelar (`CANNOT_BEFORE_2_MIN` e equivalente =
  `AINDA_NAO_PERMITIDO`); `getBalance` → saldo. `NO_NUMBERS` = `SEM_NUMERO`;
  `NO_BALANCE` = `SEM_SALDO`; `BAD_KEY` = `CREDENCIAL_INVALIDA`; `NO_ATIVATION` e
  `NO_ACTIVATION` aceitos como a mesma resposta. A chave vai na query: o adaptador nunca
  loga a URL, só `provedor`, `operacao`, `duracaoMs` e a categoria.
- `ChipSmsAdaptador`: `GET /servicos` → oferta (com `chipPremium`); `POST /compras` com
  `Idempotency-Key` = id da tentativa; `GET /compras/:compraId` → estado;
  `POST /compras/:compraId/cancelar`; `GET /saldo`. Valores decimais em reais convertidos
  para centavos por texto (sem ponto flutuante).
- `OnlineSimAdaptador`: `getPrice`/`getNumbersStats` → oferta; `getNum` (+ `getState` com
  `number=1` para o número) → compra; `getState` com `message_to_code=1` → estado
  (`TZ_NUM_WAIT`/`TZ_NUM_PREPARE` = aguardando, `TZ_NUM_ANSWER` = código, `TZ_OVER_*` ou
  `ERROR_NO_ITEMS` = encerrada); `setOperationOk` → concluir ou cancelar
  (`NO_COMPLETE_TZID` = `AINDA_NAO_PERMITIDO`); `getBalance` → saldo.
- `SimuladoAdaptador`: estado em Redis `simulado:ativacao:<referencia>` (TTL 1 h); número
  `+55119` + 8 dígitos aleatórios; código de 6 dígitos depois do atraso; comportamento por
  `PROVEDOR_SIMULADO_COMPORTAMENTO` (`ENTREGA`, `SEM_CODIGO`, `SEM_NUMERO`, `LENTO`);
  custo fixo `PROVEDOR_SIMULADO_CUSTO_CENTAVOS`.

### Máquina de estados da tentativa

```text
COMPRANDO ──► AGUARDANDO_CODIGO ──► CODIGO_RECEBIDO ──► CONCLUIDA
    │               │      ▲              (novos códigos atualizam, mesmo estado)
    │               │      └─ (cancelamento recusado: código já chegou)
    │               ├──► CANCELAMENTO_PENDENTE ──► CANCELADA
    │               └──► CANCELADA (motivo CLIENTE | EXPIRACAO | TROCA | PROVEDOR)
    ├──► FALHOU (compra recusada)
    └──► INCERTA (tempo esgotado na compra; sem referência)
```

### Fluxos principais

1. **Solicitar número** (`SolicitarNumeroCasoDeUso`, chamado pela 006 fora de transação):
   entrada `{ pedidoId, organizacaoId, nivel, ordemTentativa, precoVendaCentavos,
   prazoOrcamentoEm }` (os provedores já usados com número no pedido são lidos de
   `tentativas` pelo `pedidoId`) → lê ofertas do cache e taxas → estratégia
   ordena os candidatos (RF09 a RF11) → para cada candidato, enquanto houver orçamento:
   grava tentativa `COMPRANDO` (transação curta) → `comprarNumero` com tempo limite →
   sucesso: grava `AGUARDANDO_CODIGO` (RF13), zera falhas, agenda a primeira consulta e
   devolve; recusa: `FALHOU` + `RegistrarFalhaProvedor` e próximo candidato; tempo
   esgotado: `INCERTA` (RF14). Saída: `{ tentativaId, numeroTelefone, operadora,
   cancelavelApos, prazoMaximoProvedorEm, suportaNovoSms, ordem }`.
2. **Consulta** (fila `provedores-consulta`, job `consultar-tentativa`, `jobId`
   `consultar-<tentativaId>-<n>`): carrega a tentativa → se não está aguardando, termina →
   `consultarEstado` → `RegistrarCodigo` (RF18) ou encerrada pelo provedor (RF19) →
   reagenda com `intervaloConsultaSegundos` enquanto RF17 valer. O webhook enfileira um job
   extra imediato (`consultar-<tentativaId>-webhook-<entrega>`).
3. **Código registrado**: transação bloqueia a tentativa → compara com o código atual →
   grava → `aposConfirmar` publica `provedores.codigo_recebido`. A 006 ouve o evento e,
   como rede de segurança, a varredura da 006 confere tentativas com código e pedidos
   ainda aguardando.
4. **Cancelar** (`CancelarTentativaCasoDeUso`, síncrono para a 006): `cancelar` no
   adaptador → resultado conforme RF20; `CANCELAMENTO_PENDENTE` agenda
   `cancelar-tentativa` para `cancelavel_apos` (ou backoff da 001 em erro). Saída
   `{ resultado: 'CANCELADA' | 'CANCELAMENTO_PENDENTE' | 'CODIGO_JA_RECEBIDO' }`.
5. **Ofertas** (fila `provedores-ofertas`, Job Scheduler `atualizar-ofertas` a cada 30 s):
   um job por provedor ativo, cada um com tempo limite; grava
   `provedores:ofertas:<codigo>` (TTL 60 s) e `provedores:taxa:<codigo>` (TTL 60 s); erro
   conta falha (RF23) e deixa a chave expirar.
6. **Saldo** (fila `provedores-saldo`, Job Scheduler a cada 600 s): `consultarSaldo` →
   converte para reais → grava em `provedores` → regra do alerta (RF24).
7. **Webhook ChipSMS** (`POST /v1/webhooks/provedores/chipsms`): valida assinatura e
   horário → `SET NX` de `provedores:webhook:chipsms:<X-ChipSMS-Delivery>` (24 h; repetida
   responde 200 sem processar) → `sms.received` ou `purchase.cancelled` → tentativa pela
   referência → enfileira consulta → `200` em menos de 10 s.
8. **Webhook OnlineSim** (`POST /v1/webhooks/provedores/onlinesim/{token}`): SHA-256 do
   token comparado em tempo constante com `token_webhook_hash` → `webhook_type =
   receiving_sms` → tentativa por `operation_id` → enfileira consulta → `200`. Operação
   desconhecida → `200` + log `warn`.
9. **Manutenção** (fila `provedores-manutencao`): `varrer-tentativas` a cada 60 s
   (`COMPRANDO` há mais de 2 min → `INCERTA`; `CANCELAMENTO_PENDENTE` sem job → reagenda;
   `AGUARDANDO_CODIGO` sem job de consulta → reagenda) e `limpar-codigos` diário às 04:00
   `America/Sao_Paulo` (RF30).

### Contratos (API / dados)

**Webhooks recebidos**

| Rota | Autenticação | Resposta |
|---|---|---|
| `POST /v1/webhooks/provedores/chipsms` | `X-ChipSMS-Timestamp`, `X-ChipSMS-Signature: sha256=<hex>`, `X-ChipSMS-Event`, `X-ChipSMS-Delivery`; corpo bruto | `200 { "recebido": true }`; `401 PROVEDORES_WEBHOOK_ASSINATURA_INVALIDA` |
| `POST /v1/webhooks/provedores/onlinesim/{token}` | token secreto no caminho (43 caracteres base64url) | `200 { "recebido": true }`; `404 PROVEDORES_WEBHOOK_TOKEN_INVALIDO` |

O caminho com token é redigido no log (`/v1/webhooks/provedores/onlinesim/[REDIGIDO]`),
regra acrescentada à redação da 001. A aplicação passa a ser criada com `rawBody: true`.

**Evento de domínio** `provedores.codigo_recebido` (consumido pela 006): `{ tentativaId,
pedidoId, organizacaoId, recebidoEm, primeiroCodigo: boolean }` (sem o código; a 006 lê
pela `ConsultarTentativaCasoDeUso`). **`provedores.tentativa_encerrada`**: `{ tentativaId,
pedidoId, organizacaoId, motivo: 'PROVEDOR', ocorridoEm }`.

**`ConsultarTentativaCasoDeUso`** → `{ id, pedidoId, ordem, status, numeroTelefone,
codigo | null, codigoRecebidoEm | null, cancelavelApos, prazoMaximoProvedorEm,
suportaNovoSms, novoSmsSolicitadoEm | null }` (sem provedor; para a 010, a variante
`ListarTentativasCasoDeUso` inclui provedor e custos).

**`ConsultarDisponibilidadeNiveisCasoDeUso`** — entrada `{ precosVendaCentavos: {
BRONZE?, SILVER?, GOLD? }, pedidoId?: uuid }` (com `pedidoId`, exclui os provedores já
usados com número naquele pedido, para a decisão de troca); saída `{ BRONZE: boolean, SILVER:
boolean, GOLD: boolean }` (existe ao menos um candidato pela estratégia, aplicando o RF11;
nível sem preço informado sai `false`). Só lê o cache (RF06).

**Casos de uso de administração (entradas)**: `ConfigurarProvedor({ codigo, credencial?,
segredoWebhook?, configuracao? })`; `AtivarProvedor({ codigo })`; `DesativarProvedor({
codigo })`; `DefinirPrioridadeProvedor({ codigo, prioridade: 1..100 })`;
`RegistrarCotacaoDolar({ valor: "5.432100", informadaEm: "AAAA-MM-DD" })`;
`GerarTokenWebhookOnlineSim()` → `{ url: "API_URL/v1/webhooks/provedores/onlinesim/<token>" }`;
`ListarTentativas({ pagina, tamanho, provedor?, status?, de?, ate?, organizacaoId? })`;
`ConsultarCustosPorPedidos({ pedidoIds (até 100) })` → `{ [pedidoId]: custoBrlCentavos }`.

`ProvedorResumo` (saída de `ListarProvedoresCasoDeUso`, contrato que a 010 expõe):

```json
{
  "codigo": "SVN",
  "nome": "SMS Verification Number",
  "ativo": true,
  "prioridade": 2,
  "credencialConfigurada": true,
  "retiradoAte": null,
  "motivoRetirada": null,
  "saldo": { "valorCentavos": 4120, "moeda": "USD", "valorBrlCentavos": 22378, "lidoEm": "2026-12-03T12:00:00.000Z" },
  "oferta": { "disponivel": true, "quantidade": 312, "custoCentavos": 165, "moeda": "USD", "custoBrlCentavos": 897, "custoPremiumBrlCentavos": null, "cotacao": "5.432100", "atualizadaEm": "2026-12-03T12:00:30.000Z" },
  "taxaEntrega": { "percentual": 82.5, "amostra": 40, "origem": "MEDIDA" },
  "ultimos7Dias": { "tentativas": 48, "comCodigo": 33, "custoSemCodigoBrlCentavos": 6280 },
  "capacidades": { "suportaNovoSms": true, "suportaPremium": false, "recebeWebhook": false, "cancelamentoMinimoSegundos": 120, "janelaMaximaSegundos": 1200 }
}
```

`custoSemCodigoBrlCentavos` mede o prejuízo de tentativas sem código não reembolsadas (o
sistema não sabe se o fornecedor reembolsou; para sms24h e SVN o reembolso é automático e
o valor é informativo; para OnlineSim, prejuízo provável).

**Notificações** (003, sem organização, destino `{ perfilPlataforma: "SUPER_ADMIN" }`):
`provedores.saldo_baixo` ("Saldo baixo no provedor SVN: R$ 98,40"), `provedores.retirado`
("O provedor ChipSMS saiu do roteamento por 15 min: sem saldo"), link `/admin/provedores`.

**Auditoria**: `provedores.configurado` (campos alterados, nunca valores de segredo),
`provedores.ativado`, `provedores.desativado`, `provedores.prioridade_alterada`,
`provedores.cotacao_registrada`, `provedores.token_webhook_gerado`; retiradas automáticas
com ator `SISTEMA` (`provedores.retirado`).

**Catálogo de erros**

| `codigo` | HTTP | Quando |
|---|---|---|
| `PROVEDORES_SEM_NUMERO_DISPONIVEL` | 503 | RF12 (a 006 converte para o erro de pedido) |
| `PROVEDORES_PROVEDOR_NAO_ENCONTRADO` | 404 | código fora do catálogo |
| `PROVEDORES_CONFIGURACAO_INVALIDA` | 400 | RF25 |
| `PROVEDORES_CREDENCIAL_AUSENTE` | 422 | RF26 |
| `PROVEDORES_SIMULADO_EM_PRODUCAO` | 422 | RF04 |
| `PROVEDORES_COTACAO_INVALIDA` | 400 | RF07 |
| `PROVEDORES_WEBHOOK_ASSINATURA_INVALIDA` | 401 | RF15 |
| `PROVEDORES_WEBHOOK_TOKEN_INVALIDO` | 404 | RF16 |
| `PROVEDORES_TENTATIVA_NAO_ENCONTRADA` | 404 | tentativa inexistente |
| `PROVEDORES_NOVO_SMS_INDISPONIVEL` | 422 | RF22 |
| `PROVEDORES_INTEGRACAO_INDISPONIVEL` | 502 | operação síncrona que falhou no fornecedor |

### Modelo de dados

`prisma/schema/provedores.prisma`:

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `provedores` | `id`, `codigo` (`CodigoProvedor`), `nome`, `ativo` bool, `prioridade` int, `credencial_cifrada` null, `segredo_webhook_cifrado` null, `token_webhook_hash` null, `configuracao` jsonb (validada por Zod do protocolo, com padrões), `moeda` (`BRL`/`USD`), `retirado_ate` null, `motivo_retirada` null (`FALHAS`/`SEM_SALDO`/`CREDENCIAL_INVALIDA`), `falhas_seguidas` int, `saldo_centavos` bigint null, `saldo_moeda` null, `saldo_brl_centavos` bigint null, `saldo_lido_em` null, `alerta_saldo_enviado_em` null, `criado_em`, `atualizado_em` | `unique(codigo)` |
| `tentativas` | `id`, `pedido_id` uuid, `organizacao_id` uuid, `provedor_id` FK, `ordem` int, `premium` bool, `status` (`StatusTentativa`), `motivo_encerramento` null (`CLIENTE`/`EXPIRACAO`/`TROCA`/`PROVEDOR`), `referencia_externa` null, `numero_telefone` null, `operadora` null, `custo_centavos` bigint null, `custo_moeda` null, `cotacao_usada` decimal(12,6) null, `custo_brl_centavos` bigint null, `custo_adicional_brl_centavos` bigint default 0, `codigo` null, `texto_sms` null, `codigo_recebido_em` null, `codigo_atualizado_em` null, `numero_obtido_em` null, `prazo_maximo_provedor_em` null, `cancelavel_apos` null, `novo_sms_solicitado_em` null, `motivo_falha` null (categoria do `ErroProvedor`), `finalizada_em` null, `codigos_apagados_em` null, `criado_em`, `atualizado_em` | `unique(provedor_id, referencia_externa)`; índices `(pedido_id, ordem)`, `(provedor_id, criado_em)`, `(status, atualizado_em)`, parcial `(codigo_recebido_em) WHERE codigo IS NOT NULL` (SQL na migração) |
| `cotacoes_dolar` | `id`, `valor` decimal(12,6), `informada_em` date, `registrada_por_usuario_id` FK, `criado_em` | índice `(informada_em DESC, criado_em DESC)` |

`pedido_id` não tem chave estrangeira nesta spec (o módulo `pedidos` nasce na 006, que
acrescenta a FK na migração dela). Provedor sem linha aparece em `ListarProvedores` como
"não configurado" e `ConfigurarProvedor` cria a linha (inativa).

Padrões de `configuracao` por código: `SMS24H` `{ urlBase, servico: "wa", pais: 73,
cancelamentoMinimoSegundos: 120, janelaMaximaSegundos: 1200, intervaloConsultaSegundos: 5 }`;
`SVN` `{ ..., lang: "en", compraJson: true, custoNovoSmsPercentual: 10 }`; `CHIPSMS`
`{ urlBase, cancelamentoMinimoSegundos: 180, janelaMaximaSegundos: 1200,
intervaloConsultaSegundos: 15 }`; `ONLINESIM` `{ urlBase, servico, pais, cancelamentoMinimoSegundos: 300,
janelaMaximaSegundos: 900, intervaloConsultaSegundos: 10 }` (`servico` e `pais` sem padrão
e obrigatórios para ativar: o guia não confirma o slug do WhatsApp nem o código do Brasil;
o Gabriel confere com o fornecedor, ADR-010);
`SIMULADO` `{ cancelamentoMinimoSegundos: 30, janelaMaximaSegundos: 1200,
intervaloConsultaSegundos: 2 }`. URLs base e nomes de serviço conferidos nos guias na
execução.

Conversão USD → BRL (ADR-005): `custoBrlCentavos = ⌈custoUsdCentavos × cotacaoMicro /
1 000 000⌉`, só inteiros (`bigint`).

Redis: `provedores:ofertas:<codigo>` e `provedores:taxa:<codigo>` (60 s),
`provedores:webhook:chipsms:<entrega>` (24 h), `provedores:limite:<codigo>:<janela>`,
`simulado:ativacao:<referencia>` (1 h).

**Filas**: `provedores-ofertas` (Job Scheduler `atualizar-ofertas`, 30 s),
`provedores-saldo` (Job Scheduler `atualizar-saldos`, 600 s), `provedores-consulta`
(`consultar-tentativa`, `cancelar-tentativa`, `concluir-tentativa`),
`provedores-manutencao` (Job Scheduler `varrer-tentativas`, 60 s; `limpar-codigos`, cron
`0 4 * * *` `America/Sao_Paulo`). `jobId` sem `:`.

Migração local: `pnpm prisma migrate dev --name provedores_roteamento`.

### Integrações externas

sms24h, SVN, ChipSMS e OnlineSim por HTTPS, conforme os guias. **Nenhum teste ou agente
chama um fornecedor real** (gasta dinheiro): cada adaptador é testado contra um servidor
HTTP falso local (`node:http`) que reproduz as respostas documentadas nos guias, inclusive
as de erro e as grafias alternativas (`NO_ATIVATION`/`NO_ACTIVATION`). Credenciais reais e
URLs de webhook nos painéis dos fornecedores são configuradas pelo Gabriel.

### Configuração (novas variáveis; nomes, sem valores reais)

`PROVEDORES_OFERTAS_INTERVALO_SEGUNDOS` (30), `PROVEDORES_OFERTAS_TTL_SEGUNDOS` (60),
`PROVEDORES_SALDO_INTERVALO_SEGUNDOS` (600), `PROVEDORES_SALDO_ALERTA_CENTAVOS` (10000),
`PROVEDORES_FALHAS_PARA_RETIRADA` (5), `PROVEDORES_RETIRADA_SEGUNDOS` (900),
`PROVEDORES_TIMEOUT_MS` (8000), `PROVEDORES_COMPRA_TIMEOUT_MS` (5000),
`PROVEDORES_WEBHOOK_TOLERANCIA_SEGUNDOS` (300), `ROTEAMENTO_TAXA_ENTREGA_DIAS` (7),
`ROTEAMENTO_AMOSTRA_MINIMA` (20), `ROTEAMENTO_TAXA_PADRAO_PERCENTUAL` (50),
`COTACAO_DOLAR_INICIAL` (texto decimal), `COTACAO_DOLAR_INICIAL_DATA` (`AAAA-MM-DD`),
`COTACAO_DOLAR_DIAS_AVISO` (7), `PROVEDORES_RETENCAO_CODIGO_DIAS` (30),
`PROVEDOR_SIMULADO_ATRASO_CODIGO_SEGUNDOS` (8), `PROVEDOR_SIMULADO_COMPORTAMENTO`
(`ENTREGA`), `PROVEDOR_SIMULADO_CUSTO_CENTAVOS` (300). Credenciais dos fornecedores não são
variáveis de ambiente: ficam cifradas na tabela (RNF-05).

### Seed local (extensão)

Provedor `SIMULADO` ativo com prioridade 1; linhas de `SMS24H`, `SVN`, `CHIPSMS` e
`ONLINESIM` inativas, sem credencial; uma cotação de exemplo com a data do dia.

## Dependências

- Specs 001 e 003 (002 indiretamente).
- Guias de integração dos quatro fornecedores e o comparativo.
- Nenhuma biblioteca nova (`fetch`, `node:crypto`, `node:http` nos testes).
- Consumidores: 006 (pedidos), 010 (painel).

## Decisões técnicas (ADRs)

### ADR-001 — Tentativas pertencem ao módulo `provedores` (atende: RF13, RF18, RF27)
- **Contexto:** a tentativa carrega custo, provedor e referência externa, que o cliente não
  pode ver; o pedido só precisa de número, prazos e código.
- **Decisão:** tabela `tentativas` e máquina de estados aqui; a 006 guarda só o id da
  tentativa atual e consulta pelos casos de uso exportados.
- **Motivo:** o nome e o custo do provedor nunca chegam ao módulo de pedidos (ADR-008 do
  produto). Descartado: tentativas dentro de `pedidos` (vazaria o fornecedor para o
  domínio do pedido).

### ADR-002 — Um adaptador para o protocolo sms-activate, configurado por instância (atende: RF01)
- **Decisão:** `SmsActivateAdaptador` atende sms24h e SVN com configuração (URL, `lang`,
  compra em JSON, parâmetros fixos); diferenças de formato de `getPrices` ficam em funções
  de leitura escolhidas pela configuração.
- **Motivo:** skill `provedores-roteamento` e guias. Descartado: dois adaptadores
  duplicados.

### ADR-003 — Compra recusada não conta como tentativa do pedido; tempo esgotado vira `INCERTA` (atende: RF12, RF14)
- **Contexto:** o cache pode dizer "disponível" e a compra falhar; DP-02 limita tentativas
  com número (Bronze 1).
- **Decisão:** dentro do orçamento de 10 s, a recusa passa para o próximo candidato da
  mesma estratégia; só conta como tentativa do pedido a compra que trouxe número. Compra
  sem resposta no tempo limite vira `INCERTA` (pode ter sido cobrada pelo fornecedor e
  ficar sem número), conta falha e aparece no painel; a ChipSMS repete uma vez com a mesma
  `Idempotency-Key`.
- **Motivo:** o cliente recebe número quando existe algum disponível; o risco de compra
  invisível é medido. Descartado: falhar o pedido na primeira recusa (pior experiência),
  repetir compra no sms-activate (sem idempotência, pode comprar dois números).

### ADR-004 — Nunca vender abaixo do custo (atende: RF11)
- **Contexto:** o Gold escolhe pela taxa de entrega, que pode apontar para um provedor caro;
  o PRD não proíbe vender com prejuízo, mas o preço do nível é definido pela Cronn.
- **Decisão:** candidato com custo em reais (com premium) acima do preço de venda é
  descartado; no SVN, o preço de venda vira `maxPrice` convertido.
- **Motivo:** margem nunca negativa por roteamento. Descartado: permitir (prejuízo
  silencioso). **Consequências:** nível com preço abaixo do custo de todos fica
  indisponível (a 006 mostra "indisponível no momento").

### ADR-005 — Cotação em micro-unidades e arredondamento para cima (atende: RF05, RF07)
- **Contexto:** a skill pede a regra de arredondamento; DP-20 define a origem da cotação.
- **Decisão:** cotação `decimal(12,6)` no banco e `bigint` de micro-unidades no domínio;
  custo em reais arredondado para cima ao centavo; a cotação usada é gravada na tentativa.
- **Motivo:** sem ponto flutuante; arredondar para cima é conservador para a margem.
  Descartado: arredondamento bancário (pode subestimar custo em 1 centavo).

### ADR-006 — Taxa de entrega com amostra mínima e taxa declarada como reserva (atende: RF08, RF10)
- **Decisão:** sucesso = tentativa com número que recebeu código; falha = tentativa com
  número encerrada sem código por expiração, troca ou provedor; cancelamento do cliente
  não entra. Menos de 20 na amostra de 7 dias → taxa declarada (estatística do SVN) ou 50%.
- **Motivo:** o Gold não pode premiar um provedor com 1 acerto em 1. Descartado: taxa
  bruta sem amostra mínima.

### ADR-007 — Webhook sempre vira consulta na API (atende: RF15 a RF18)
- **Contexto:** RF-ROT-08 exige confirmação só para webhook sem assinatura; a ChipSMS
  assina.
- **Decisão:** os dois webhooks só enfileiram uma consulta imediata da tentativa; o código
  sempre entra por `consultarEstado`.
- **Motivo:** um único caminho de registro de código (idempotente e testado); custo de uma
  chamada a mais, dentro do RNF05. Descartado: usar o código do corpo da ChipSMS (dois
  caminhos para manter).

### ADR-008 — Consulta por job autorreagendado por tentativa (atende: RF17, RNF04)
- **Decisão:** cada tentativa ativa tem um job atrasado `consultar-tentativa` que se
  reagenda no intervalo do provedor; a varredura de 60 s recria jobs perdidos; um limitador
  Redis por provedor segura o ritmo (OnlineSim 200/min).
- **Motivo:** latência baixa sem varrer tudo a cada segundo. Descartado: um Job Scheduler
  global de 5 s que consulta todas (rajadas e consultas desnecessárias).

### ADR-009 — Falha e retirada contadas no banco (atende: RF23)
- **Decisão:** `falhas_seguidas` e `retirado_ate` na linha do provedor, atualizados em
  transação curta; o roteador ignora quem tem `retirado_ate > agora`; a volta é automática.
- **Motivo:** vale para todas as instâncias da API e aparece no painel. Descartado: contador
  só em memória.

### ADR-010 — OnlineSim nasce desativada (atende: RF26)
- **Contexto:** a OnlineSim não reembolsa automaticamente (PRD, Riscos).
- **Decisão:** a linha nasce inativa; ativar é decisão do Super Admin depois de confirmar a
  política com o fornecedor; o painel mostra o prejuízo medido (RF27).
- **Motivo:** recomendação do próprio PRD.

### ADR-011 — Provedor Simulado em Redis, recusado em produção (atende: RF04)
- **Decisão:** `SimuladoAdaptador` com estado no Redis e comportamentos configuráveis
  (inclusive sem código e sem número, para testar expiração e troca); em produção não é
  registrado e não pode ser ativado.
- **Motivo:** DP-16; testes de ponta a ponta sem fornecedor. Descartado: servidor falso
  sempre ligado no ambiente local (mais um processo).

### ADR-012 — Integração com a spec 002 no repositório real (atende: RF04, RF15, RF16)
- **Contexto:** a 005 foi implementada numa cópia paralela, partindo da fundação (001),
  enquanto a 002 era executada no repositório real.
- **Decisão:** migração regenerada depois das migrações da 002 (`provedores_roteamento`, com
  o índice parcial manual); webhooks marcados com `@Publica()`; o seed local reativa o
  `SIMULADO` se ele estiver inativo; o notificador de saldo baixo passa a usar a
  `CriarNotificacaoCasoDeUso` quando a spec 003 existir.
- **Motivo:** ordem correta das migrações, fornecedores sem 401 da guarda global de sessão e
  ambiente local sempre utilizável.

## Riscos e trade-offs

- Compra `INCERTA` no sms-activate (sem idempotência) pode ter sido cobrada → aparece no
  painel; tempo limite de 5 s reduz a chance.
- Limite diário de cancelamento da ChipSMS → cancelamentos recusados ficam
  `CANCELAMENTO_PENDENTE` e o número vence no fornecedor; o custo entra no prejuízo.
- Formatos de `getPrices` não confirmados na documentação (guia do sms24h) → adaptador
  recusa formato desconhecido (`RESPOSTA_DESCONHECIDA`), o provedor fica indisponível, e o
  Gabriel confere com a primeira chamada real autorizada.
- Cotação velha distorce o custo do SVN e da OnlineSim → aviso de 7 dias (DP-20).
- Volume de consultas cresce com pedidos simultâneos → limitador por provedor; webhook da
  ChipSMS reduz consultas.
- Código chega depois do cancelamento local → descartado (o pedido já liberou a reserva);
  sem cobrança ao cliente.

## Critérios de aceitação

Unitários (Jest; portas, relógio e cache falsos) e de integração (Testcontainers com
PostgreSQL e Redis; servidores HTTP falsos de cada fornecedor).

- [ ] (RF01) O teste de arquitetura DEVE falhar se `pedidos` importar qualquer arquivo de
  `provedores/infraestrutura` ou se um tipo do domínio de `provedores` tiver campo com
  nome de status do fornecedor. (unitário/lint)
- [ ] (RF02) `getStatus` respondendo `STATUS_QUALQUER` DEVE gerar `ErroProvedor`
  `RESPOSTA_DESCONHECIDA` e log sem a URL. (unitário do adaptador)
- [ ] (RF03) Depois de `ConfigurarProvedor` com credencial, a coluna DEVE começar com `v1.`
  (formato do `Cifrador`) e `ListarProvedores` DEVE trazer só `credencialConfigurada: true`.
  (integração)
- [ ] (RF04) `AtivarProvedor({ codigo: "SIMULADO" })` com `NODE_ENV=production` DEVE dar 422
  `PROVEDORES_SIMULADO_EM_PRODUCAO`; no ambiente local, o Simulado DEVE entregar código 8 s
  (relógio falso) depois da compra. (unitário + integração)
- [ ] (RF05) Com cotação 5,432100 e oferta do SVN de 165 centavos de dólar, o cache DEVE
  ter `custoBrlCentavos: 897` (⌈896,3⌉) e `cotacao: "5.432100"`, com TTL ≤ 60 s.
  (unitário + integração)
- [ ] (RF06) Durante `SolicitarNumero`, o servidor falso NÃO DEVE receber chamadas de
  oferta; provedor sem chave no cache NÃO DEVE ser escolhido. (integração)
- [ ] (RF07) Sem cotação no banco, a vigente DEVE ser `COTACAO_DOLAR_INICIAL`; cotação
  informada há 8 dias DEVE vir com `desatualizada: true`; valor `0.5` ou `5,43` DEVE dar
  400 `PROVEDORES_COTACAO_INVALIDA`. (unitário + integração)
- [ ] (RF08) Com 30 tentativas (24 com código, 3 sem, 3 canceladas pelo cliente), a taxa
  DEVE ser 24/27 = 88,9%; com 10 tentativas e taxa declarada 70, DEVE ser 70; sem declarada,
  50. (unitário)
- [ ] (RF09) Com ofertas A 500, B 450 (já usado no pedido), C 480, a Silver DEVE escolher
  C; empate de custo DEVE escolher a menor prioridade. (unitário)
- [ ] (RF10) Com taxas A 90%, B 95% (premium disponível), a Gold DEVE comprar em B com
  `premium: true` (servidor falso recebe `chipPremium`). (unitário + integração)
- [ ] (RF11) Com preço de venda 900 e custos 950 e 880, só o de 880 DEVE ser candidato.
  (unitário)
- [ ] (RF12) Primeiro candidato respondendo `NO_NUMBERS`, segundo entregando número: o
  resultado DEVE ser o número do segundo, com duas linhas em `tentativas` (`FALHOU` e
  `AGUARDANDO_CODIGO`) e a mesma `ordem`; todos recusando DEVE dar
  `PROVEDORES_SEM_NUMERO_DISPONIVEL`. (integração)
- [ ] (RF13) A tentativa com número DEVE ter `numero_telefone` em E.164, custos,
  `cotacao_usada`, `cancelavel_apos = numero_obtido_em + 120 s` (sms24h) e a saída NÃO DEVE
  conter o código do provedor. (integração)
- [ ] (RF14) Servidor falso que não responde em 5 s DEVE levar a `INCERTA` e ao próximo
  candidato; na ChipSMS, a segunda chamada DEVE levar a mesma `Idempotency-Key`.
  (integração)
- [ ] (RF15) Webhook com assinatura certa DEVE responder 200 e gerar
  `provedores.codigo_recebido` depois da consulta; a mesma `X-ChipSMS-Delivery` repetida
  NÃO DEVE gerar segunda consulta; assinatura errada ou `X-ChipSMS-Timestamp` com 301 s de
  diferença DEVE dar 401. (integração)
- [ ] (RF16) Webhook da OnlineSim com token errado DEVE dar 404; com token certo e
  `getState` ainda sem SMS, NÃO DEVE registrar código; o log DEVE mostrar o caminho com
  `[REDIGIDO]`. (integração)
- [ ] (RF17) Tentativa do sms24h DEVE ser consultada a cada 5 s (relógio falso) até o
  código e parar depois do prazo. (integração)
- [ ] (RF18) `STATUS_OK:123456` duas vezes DEVE gerar um evento; depois de novo SMS,
  `STATUS_OK:654321` DEVE atualizar o código, manter `codigo_recebido_em` e gerar evento com
  `primeiroCodigo: false`. (integração)
- [ ] (RF19) `purchase.cancelled` da ChipSMS sem código DEVE levar a `CANCELADA` motivo
  `PROVEDOR` e publicar `provedores.tentativa_encerrada`. (integração)
- [ ] (RF20) Cancelar antes do mínimo (servidor responde `CANNOT_BEFORE_2_MIN`) DEVE dar
  `CANCELAMENTO_PENDENTE` com job agendado para `cancelavel_apos`; servidor dizendo que já
  há SMS DEVE dar `CODIGO_JA_RECEBIDO` com o código gravado. (integração)
- [ ] (RF21) Concluir no sms24h DEVE chamar `setStatus 6`; servidor com erro 500 DEVE
  manter a tentativa `CODIGO_RECEBIDO` com job de repetição. (integração)
- [ ] (RF22) Novo SMS no SVN DEVE chamar `setStatus 3`, registrar
  `custo_adicional_brl_centavos` = 10% do custo e retomar a consulta; na OnlineSim DEVE dar
  `PROVEDORES_NOVO_SMS_INDISPONIVEL`. (integração)
- [ ] (RF23) 5 erros 500 seguidos DEVEM retirar o provedor por 15 min (relógio falso) e ele
  DEVE voltar sozinho depois; `NO_BALANCE` DEVE retirar na hora e notificar os Super
  Admins. (integração)
- [ ] (RF24) Saldo indo de 12 000 para 9 800 DEVE gerar uma notificação; 9 500 depois NÃO;
  subir para 15 000 e cair para 9 000 DEVE gerar outra. (integração)
- [ ] (RF25) Configuração do SVN com `lang: "ru"` DEVE dar 400
  `PROVEDORES_CONFIGURACAO_INVALIDA`; a auditoria NÃO DEVE conter a credencial. (integração)
- [ ] (RF26) Ativar ChipSMS sem credencial DEVE dar 422 `PROVEDORES_CREDENCIAL_AUSENTE`;
  desativar DEVE tirar o provedor do próximo `SolicitarNumero`. (integração)
- [ ] (RF27) `ListarProvedores` DEVE trazer os cinco códigos, com "não configurado" para os
  sem linha, e `custoSemCodigoBrlCentavos` igual à soma das tentativas sem código em 7
  dias. (integração)
- [ ] (RF28) Gerar o token duas vezes DEVE invalidar o primeiro (404 com ele) e o banco
  DEVE ter só o hash. (integração)
- [ ] (RF29) `ConsultarCustosPorPedidos` DEVE somar custo e custo adicional só das
  tentativas com código de cada pedido. Cobrança sem código (possível na OnlineSim) aparece só
  no saldo do provedor. (integração)
- [ ] (RF30) Tentativa com código de 31 dias DEVE ficar com `codigo` e `texto_sms` nulos e
  `codigos_apagados_em` preenchido; a de 29 dias, intacta. (integração)
- [ ] (RNF03) Nos testes dos adaptadores, nenhum log capturado DEVE conter a credencial de
  teste, `api_key=`, o token do webhook, código ou texto do SMS. (integração)

## Plano de implementação

1. Domínio: códigos, `Tentativa`, `CotacaoDolar`, `ConversorMoeda`, `TaxaEntrega`,
   estratégias, erros, com 100% de cobertura.
2. Schema `provedores.prisma`, índices parciais, migração local `provedores_roteamento`.
3. Porta `ProvedorNumerosPorta` e `SimuladoAdaptador`.
4. Servidores HTTP falsos (sms-activate, ChipSMS, OnlineSim) e adaptadores reais, um por vez,
   com o mapeamento de estados de cada guia.
5. `RegistroProvedores` (cifra/decifra, configuração por Zod, recarga).
6. Cotação, cache de ofertas (fila `provedores-ofertas`) e taxa de entrega.
7. `SolicitarNumeroCasoDeUso` com orçamento, falhas e retirada.
8. Consulta periódica, `RegistrarCodigo`, eventos, cancelar, concluir, novo SMS (fila
   `provedores-consulta`).
9. Webhooks ChipSMS e OnlineSim, `rawBody`, redação do caminho com token.
10. Saldo e alerta (fila `provedores-saldo`); notificações.
11. Manutenção e limpeza (fila `provedores-manutencao`).
12. Casos de uso de administração e consultas para a 010; auditoria.
13. Variáveis no esquema Zod e no exemplo de ambiente; seed local.
14. `pnpm check`, `pnpm test:integration`; propagar ADRs ao `.spec/prd.md`.

## Skills relacionadas

- `.agents/skills/provedores-roteamento/` — porta, adaptadores, estratégias, webhooks.
- `.agents/skills/filas-tarefas/` — Job Schedulers, jobs autorreagendados, `jobId`.
- `.agents/skills/seguranca/` — cifra de credenciais, assinatura, token na URL, logs.
- `.agents/skills/database/` — tabelas, índices parciais, transações curtas.
- `.agents/skills/carteira-financeiro/` — `Dinheiro` com moeda e conversão.
- `.agents/skills/logs-erros/` — `PROVEDORES_*`, redação.
- `.agents/skills/tecnologias/bullmq/`, `tecnologias/redis/`, `tecnologias/prisma/`,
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
