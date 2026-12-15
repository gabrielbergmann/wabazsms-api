# Spec 010 — Administração da plataforma (Super Admin e Suporte)

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`) e os referencia.

| Campo | Valor |
|-------|-------|
| ID | 010 |
| Slug | `administracao-plataforma` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-07 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Dar à Cronn um painel administrativo pela API (`/v1/plataforma/...`) para configurar
provedores, preços e cotação, consultar organizações, usuários, pedidos, recargas,
landings e auditoria, bloquear contas, ajustar saldo e estornar pedidos com motivo, e
acompanhar receita, custo, margem e taxa de entrega por provedor, com o Suporte só
lendo (HU09 do PRD; RF-ADM-01 a RF-ADM-06, RF-CAR-09, RF-ROT-11, DP-01, DP-20).

## Contexto

As regras e os dados já existem nos módulos donos: provedores, credenciais, saldo e
cotação (005); preços por nível e tentativas (006); livro-caixa com ajuste e estorno
(004); recargas (004); landings e preços da landing (008); usuários, status e perfis de
plataforma (002); organizações e status (002/003); auditoria (001). Esta spec cria o
módulo `administracao` (`src/modulos/administracao`) com os controladores da plataforma
e o painel de indicadores, e acrescenta aos módulos donos os casos de uso de consulta e
de bloqueio que só a plataforma usa. Perfis `SUPER_ADMIN` e `SUPORTE` são atributo do
usuário (002) e exigem 2FA ativa (RF-AUT-09). Não existe "entrar como cliente"
(RF-ADM-05).

## Escopo

**Dentro do escopo**
- Guarda de plataforma: só `SUPER_ADMIN` e `SUPORTE`, com 2FA ativa e verificada; Suporte
  só nas rotas de leitura.
- Provedores: listar com saldo, situação no roteamento e taxa de entrega; ativar,
  desativar, priorizar; gravar credenciais (só escrita); pedir atualização do saldo.
- Preços por nível (DP-01, sem preço = nível indisponível) e preços da landing.
- Cotação do dólar informada pelo Super Admin, com aviso de desatualizada (DP-20).
- Organizações: listar, detalhar, bloquear e desbloquear com motivo; extrato.
- Usuários: listar, detalhar, bloquear e desbloquear com motivo e encerramento de
  sessões.
- Pedidos e tentativas com provedor, custo e margem; recargas; landings (com retirada do
  ar por abuso).
- Ajuste manual de saldo e estorno manual de pedido, com motivo e `Idempotency-Key`.
- Consulta da auditoria.
- Painel de indicadores por período.
- Auditoria de toda ação de escrita da plataforma.

**Fora do escopo**
- "Entrar como cliente" ou qualquer forma de agir em nome de um cliente (RF-ADM-05).
- Criar ou alterar perfis de plataforma pela API (feito pelo comando
  `pnpm admin:definir-perfil` da 002).
- Exportação CSV no painel, gráficos prontos, relatórios agendados.
- Estorno em dinheiro, Pix de devolução ou reembolso fora da carteira (RF-CAR-07).
- Reembolso de landing (ajuste manual cobre exceções).
- Editar dados de cliente (nome, documento, membros) pela plataforma.
- Telas do painel (repositório `wabazsms-app`).

## Histórias de usuário

- **HU01** — Como Super Admin, quero configurar provedores, preços e cotação, para manter a
  operação rentável e disponível. (PRD HU09)
- **HU02** — Como Super Admin ou Suporte, quero consultar organizações, usuários, pedidos,
  tentativas, recargas, landings e a auditoria, para atender clientes e investigar
  problemas.
- **HU03** — Como Super Admin, quero bloquear e desbloquear usuários e organizações, para
  conter abuso e fraude.
- **HU04** — Como Super Admin, quero ajustar o saldo de uma organização e estornar um
  pedido com motivo, para corrigir situações excepcionais com rastreabilidade.
- **HU05** — Como Super Admin, quero ver receita, custo, margem e taxa de entrega por
  provedor num período, para acompanhar a saúde do negócio. (PRD HU09)
- **HU06** — Como Cronn, quero que o Suporte só leia e que toda alteração fique na
  auditoria, para limitar o estrago de um erro ou de uma conta comprometida.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Super Admin | Lê e altera tudo desta spec |
| Suporte | Só lê (RF-ADM-04) |
| Usuário sem perfil de plataforma | Nenhum acesso a `/v1/plataforma` |
| Módulos donos (002 a 008, 001) | Executam as regras chamadas pelos controladores da plataforma |

## Requisitos Funcionais (EARS)

**Acesso**

- **RF01** (HU06) — O sistema DEVE exigir, em toda rota `/v1/plataforma`, sessão de usuário
  com perfil `SUPER_ADMIN` ou `SUPORTE`, 2FA ativa e segundo fator verificado na sessão,
  sem depender de organização ativa. _(ubíquo)_ (RF-AUT-09)
- **RF02** (HU06) — SE o usuário não tiver perfil de plataforma, ENTÃO o sistema DEVE
  responder 403 `PLATAFORMA_ACESSO_NEGADO`; SE não tiver 2FA ativa e verificada, ENTÃO
  403 `IDENTIDADE_SEGUNDO_FATOR_OBRIGATORIO`. _(indesejado)_
- **RF03** (HU06) — SE um usuário `SUPORTE` chamar rota que altera estado, ENTÃO o sistema
  DEVE responder 403 `PLATAFORMA_SOMENTE_LEITURA` sem executar nada. _(indesejado)_ (RF-ADM-04)
- **RF04** (HU06) — O sistema NÃO DEVE oferecer rota, parâmetro ou cabeçalho que crie
  sessão, troque organização ativa ou execute ação em nome de outro usuário. _(ubíquo)_
  (RF-ADM-05)
- **RF05** (HU06) — QUANDO uma ação de escrita da plataforma for concluída, o sistema DEVE
  registrar na auditoria o autor, a ação, o recurso, o IP, o motivo (quando houver) e os
  valores antes e depois sem segredo. _(evento)_ (RF-AUD-01)

**Provedores (RF-ADM-01, RF-ROT-11, RF-ADM-06)**

- **RF06** (HU01) — O sistema DEVE listar os provedores com identificador, nome, ativo,
  prioridade, se tem credenciais configuradas, saldo em centavos e data da última
  consulta, se está fora do roteamento e até quando, e a taxa de entrega dos últimos 7
  dias, sem nunca devolver credenciais. _(ubíquo)_
- **RF07** (HU01) — QUANDO o Super Admin alterar `ativo` ou `prioridade` de um provedor, o
  sistema DEVE aplicar a alteração pelos casos de uso da 005 e registrar
  `plataforma.provedor_atualizado`. _(evento)_
- **RF08** (HU01) — QUANDO o Super Admin gravar credenciais de um provedor, o sistema DEVE
  validá-las pelo esquema do provedor (005), guardá-las cifradas, devolver só
  `credenciaisConfiguradas: true` e a data, e registrar
  `plataforma.credenciais_provedor_atualizadas` sem os valores. _(evento)_
- **RF09** (HU01) — QUANDO o Super Admin pedir a atualização do saldo de um provedor, o
  sistema DEVE enfileirar a consulta de saldo da 005 e responder 202. _(evento)_

**Preços e cotação (RF-ADM-01, DP-01, DP-20)**

- **RF10** (HU01) — O sistema DEVE listar o preço de cada nível (nulo quando não
  configurado) e o preço de cada prazo da landing, com data e autor da última alteração.
  _(ubíquo)_
- **RF11** (HU01) — QUANDO o Super Admin definir o preço de um nível (1 a 100 000 centavos)
  ou de um prazo da landing (1 a 100 000 centavos), o sistema DEVE gravá-lo para valer nos
  pedidos e publicações seguintes, sem mudar os já criados, e registrar a auditoria com o
  valor antigo e o novo. _(evento)_
- **RF12** (HU01) — QUANDO o Super Admin remover o preço de um nível, o sistema DEVE deixar o
  nível indisponível para compra (DP-01). _(evento)_
- **RF13** (HU01) — QUANDO o Super Admin informar a cotação do dólar (valor decimal com até 4
  casas, entre 1,0000 e 20,0000, e data de referência não futura), o sistema DEVE gravá-la
  pela 005 para os cálculos seguintes e registrar `plataforma.cotacao_atualizada`.
  _(evento)_
- **RF14** (HU01, HU05) — ENQUANTO a cotação vigente tiver data de referência com mais de
  `COTACAO_DOLAR_ALERTA_DIAS` (padrão 7) dias, o sistema DEVE marcá-la como
  `desatualizada: true` na consulta da cotação e no painel. _(estado)_ (DP-20)

**Organizações e usuários (RF-ADM-02)**

- **RF15** (HU02) — O sistema DEVE listar organizações com busca por nome, e-mail de
  contato ou documento (só dígitos, igual), filtro de status e paginação, e detalhar uma
  organização com dados cadastrais, documento mascarado, status, membros e perfis, saldo
  disponível e reservado e contagens de pedidos em andamento, BMs, landings e chaves de API
  ativas. _(ubíquo)_
- **RF16** (HU02) — O sistema DEVE listar usuários com busca por nome ou e-mail, filtros de
  status e de perfil de plataforma e paginação, e detalhar um usuário com organizações e
  perfis, e-mail confirmado, 2FA ativa, documento mascarado, último login e status.
  _(ubíquo)_
- **RF17** (HU03) — QUANDO o Super Admin bloquear um usuário com motivo (10 a 500
  caracteres), o sistema DEVE mudar o status para `BLOQUEADO`, encerrar todas as sessões
  dele (serviço da 002) e registrar `plataforma.usuario_bloqueado`; QUANDO desbloquear,
  DEVE voltar a `ATIVO` e registrar `plataforma.usuario_desbloqueado`. _(evento)_
- **RF18** (HU03) — SE o alvo do bloqueio for o próprio autor ou um usuário com perfil de
  plataforma, ENTÃO o sistema DEVE recusar com `PLATAFORMA_USUARIO_PROTEGIDO`. _(indesejado)_
- **RF19** (HU03) — QUANDO o Super Admin bloquear uma organização com motivo, o sistema DEVE
  mudar o status para `BLOQUEADA` e registrar `plataforma.organizacao_bloqueada`; a partir
  da resposta, toda requisição do app e da API pública nessa organização DEVE ser recusada
  com 403 `ORGANIZACAO_BLOQUEADA` e as landings dela DEVEM deixar de ser servidas; QUANDO
  desbloquear, DEVE voltar a `ATIVA`. _(evento)_
- **RF20** (HU03) — ENQUANTO a organização estiver bloqueada, o sistema DEVE continuar
  executando as rotinas que mantêm o dinheiro correto (expiração e liberação de pedidos,
  confirmação de recargas). _(estado)_

**Pedidos, recargas, landings e auditoria (RF-ADM-02, RF-ADM-06)**

- **RF21** (HU02, HU05) — O sistema DEVE listar pedidos de todas as organizações com filtros
  de organização, status, nível, provedor e período, exibindo preço de venda, custo
  cobrado pelos provedores e margem por pedido, e detalhar um pedido com tentativas
  (provedor, operadora, custo original e moeda, cotação, custo em reais, horários, tempo
  até o código e resultado), lançamentos, estornos e ativação na WABA, sem o código
  recebido nem o texto do SMS. _(ubíquo)_
- **RF22** (HU02) — O sistema DEVE listar recargas com filtros de organização, status e
  período, e o extrato de lançamentos de uma organização com filtros de tipo e período.
  _(ubíquo)_
- **RF23** (HU02, HU03) — O sistema DEVE listar e detalhar landings de todas as
  organizações (filtros de organização, status e slug) e, QUANDO o Super Admin retirar uma
  landing com motivo, DEVE chamar a retirada da 008 (sem reembolso). _(ubíquo/evento)_
- **RF24** (HU02) — O sistema DEVE listar a auditoria com filtros de ação, organização, ator,
  tipo e id do recurso e período, do mais recente para o mais antigo, paginada. _(ubíquo)_

**Ajuste e estorno (RF-CAR-09, RF-ADM-03)**

- **RF25** (HU04) — QUANDO o Super Admin lançar um ajuste de saldo numa organização com
  `valorCentavos` diferente de zero (positivo credita, negativo debita), motivo (10 a 500
  caracteres) e `Idempotency-Key`, o sistema DEVE gravar um lançamento `AJUSTE` pela 004,
  na mesma transação da auditoria `carteira.ajuste_manual`, e devolver o saldo resultante.
  _(evento)_
- **RF26** (HU04) — SE o ajuste negativo deixar o saldo disponível abaixo de zero, ou o
  valor absoluto passar de `PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS` (padrão 1 000 000), ENTÃO o
  sistema DEVE recusar com `CARTEIRA_SALDO_INSUFICIENTE` ou `PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE`.
  _(indesejado)_
- **RF27** (HU04) — QUANDO o Super Admin estornar um pedido com valor, motivo e
  `Idempotency-Key`, o sistema DEVE gravar um lançamento `ESTORNO` pela 004 creditando a
  carteira da organização do pedido e registrar `carteira.estorno_manual`. _(evento)_
  (RF-ADM-03)
- **RF28** (HU04) — SE o pedido não tiver valor capturado, ou o valor pedido somado aos
  estornos anteriores passar do valor capturado, ENTÃO o sistema DEVE recusar com
  `PLATAFORMA_ESTORNO_INVALIDO` informando o máximo estornável. _(indesejado)_

**Painel (RF-ADM-06, HU09)**

- **RF29** (HU05) — QUANDO o Super Admin ou o Suporte pedir o painel de um período (padrão
  últimos 30 dias, máximo 366 dias), o sistema DEVE devolver receita de pedidos, receita de
  landings, estornos, receita líquida, custo dos provedores, margem em centavos e em
  pontos-base, ajustes a crédito e a débito, contagem de pedidos por status final, recargas
  confirmadas (quantidade e valor) e, por provedor, tentativas, sucessos, taxa de entrega,
  tempo médio até o código, custo, saldo e situação no roteamento, além da cotação vigente.
  _(evento)_
- **RF30** (HU05) — O sistema DEVE calcular os indicadores a partir dos lançamentos e das
  tentativas gravados (fonte única), sem tabela de indicadores separada. _(ubíquo)_

## Requisitos Não-Funcionais

- **RNF01** — Listagens da plataforma: P95 ≤ 500 ms com 1 milhão de pedidos, 100 mil
  usuários e 1 milhão de registros de auditoria (índices desta spec).
- **RNF02** — Painel: P95 ≤ 1500 ms para um período de 30 dias com 100 mil pedidos.
- **RNF03** — Toda rota `/v1/plataforma` que altera estado passa pela guarda de `Origin`
  (001), tem limite na política nova `plataforma` (`LIMITE_PLATAFORMA_POR_MINUTO`, padrão
  60 por usuário) e, se movimenta dinheiro, exige `Idempotency-Key`.
- **RNF04** — Nenhuma resposta da plataforma contém credencial, token, segredo, código
  recebido, texto do SMS, PIN ou documento completo (CPF/CNPJ mascarados: CPF
  `***.456.789-**`, CNPJ `**.345.678/0001-**`).
- **RNF05** — Cobertura 100% nos casos de uso de ajuste e estorno manuais (regra de
  dinheiro, RNF-12) e no cálculo dos indicadores; ≥ 80% no módulo; integração com
  Testcontainers para ajuste, estorno e painel.

## Design técnico

**Módulo `src/modulos/administracao`** (skill `arquitetura`):

- **Apresentação:** um controlador por assunto sob `/v1/plataforma`
  (`PlataformaProvedoresControlador`, `PlataformaPrecosControlador`,
  `PlataformaCotacaoControlador`, `PlataformaOrganizacoesControlador`,
  `PlataformaUsuariosControlador`, `PlataformaPedidosControlador`,
  `PlataformaRecargasControlador`, `PlataformaLandingsControlador`,
  `PlataformaAuditoriaControlador`, `PlataformaPainelControlador`), todos com
  `@ExigePerfilPlataforma(...)`.
- **Aplicação própria:** `ObterPainelIndicadores` (orquestra resumos dos módulos donos),
  `AjustarSaldoManualmente` e `EstornarPedidoManualmente` (validam motivo e limite, chamam a
  004 numa transação com a auditoria).
- **Portas:** uma porta por módulo consultado (`ProvedoresPlataformaPorta`,
  `PedidosPlataformaPorta`, `CarteiraPlataformaPorta`, `RecargasPlataformaPorta`,
  `LandingsPlataformaPorta`, `OrganizacoesPlataformaPorta`, `UsuariosPlataformaPorta`,
  `AuditoriaPlataformaPorta`), implementadas na infraestrutura chamando os casos de uso
  exportados dos donos (ADR-001.19 da 001).
- **Guarda `PerfilPlataformaGuarda`** (apresentação, compartilhável): decorator
  `@ExigePerfilPlataforma('SUPER_ADMIN' | 'SUPORTE', ...)`; lê `perfilPlataforma`,
  `doisFatoresAtivo` e `segundoFatorVerificado` do `ContextoRequisicao` da 002; conta como
  política de acesso para a falha fechada da 002. Se a 003 já entregar guarda
  equivalente, esta spec a reaproveita em vez de criar outra.

**Casos de uso acrescentados aos módulos donos (só consultas e bloqueio):**

| Módulo | Casos de uso |
|---|---|
| `identidade` (002) | `ListarUsuariosPlataforma`, `ObterUsuarioPlataforma`, `BloquearUsuario`, `DesbloquearUsuario` (usa `EncerrarSessoesDoUsuarioCasoDeUso`) |
| `organizacoes` (002/003) | `ListarOrganizacoesPlataforma`, `ObterOrganizacaoPlataforma`, `BloquearOrganizacao`, `DesbloquearOrganizacao` |
| `carteira` (004) | `ResumirFinanceiroPeriodo`, `ListarLancamentosPlataforma`, `ObterSaldo` (se já exportado, reaproveita) |
| `pagamentos` (004) | `ListarRecargasPlataforma` |
| `provedores` (005) | `ListarProvedoresPlataforma`, `ResumirProvedoresPeriodo` (reaproveita os casos de configuração, saldo e cotação da 005) |
| `pedidos` (006) | `ListarPedidosPlataforma`, `ObterPedidoPlataforma`, `ResumirPedidosPeriodo`, `ListarPrecosNiveis`/`DefinirPrecoNivel`/`RemoverPrecoNivel` (se a 006 não os tiver) |
| `landings` (008) | `ListarLandingsPlataforma`, `ObterLandingPlataforma` (+ `RetirarLanding`, `ListarPrecosLanding`, `DefinirPrecoLanding` da 008) |
| `auditoria` (001) | `ListarAuditoria` |

**Definições do painel (RF29, RF30):** período `[de, ate)` em UTC.

- `receitaPedidosCentavos`: soma dos lançamentos de captura de pedidos no período.
- `receitaLandingsCentavos`: soma das cobranças de landing (referência
  `LANDING_PUBLICACAO`) no período.
- `estornosCentavos`: soma dos lançamentos `ESTORNO` no período.
- `receitaLiquidaCentavos` = pedidos + landings − estornos.
- `custoProvedoresCentavos`: soma do custo em reais (cotação gravada na tentativa) das
  tentativas criadas no período que o provedor cobrou, conforme o campo da 006/005 que
  marca a cobrança; na falta dele, as tentativas com código recebido.
- `margemCentavos` = `receitaPedidosCentavos − estornosDePedidosCentavos −
  custoProvedoresCentavos`; `margemBps` = margem × 10 000 ÷ receita de pedidos (0 quando a
  receita é zero), inteiro arredondado para baixo.
- Margem por pedido (RF21) = valor capturado − estornos do pedido − custo cobrado das
  tentativas do pedido.
- Por provedor: `tentativas` (finalizadas no período), `sucessos` (com código),
  `taxaEntregaBps` = sucessos × 10 000 ÷ tentativas, `tempoMedioAteCodigoSegundos`,
  `custoCentavos`.

**Escopo de idempotência nas rotas de plataforma:** o interceptor `@Idempotente()` da 001
grava a chave na organização do contexto, que a plataforma não tem. Esta spec acrescenta
ao decorator a opção de escopo vindo de parâmetro da rota
(`@Idempotente({ escopoParametro: 'organizacaoId' })`); por isso as duas rotas de
dinheiro levam `organizacaoId` no caminho, e o caso de uso confere que o pedido pertence
a essa organização (senão 404).

**Bloqueio de organização:** a recusa por requisição fica na guarda de organização da 003
(lê o status `BLOQUEADA` da organização ativa) e na guarda de chave da 009; a 008 já não
serve landings de organização bloqueada. As sessões dos membros não são encerradas (eles
podem pertencer a outras organizações); o efeito é imediato pela verificação por
requisição.

### Contratos (API / dados)

Legenda de acesso: **L** = `SUPER_ADMIN` e `SUPORTE`; **E** = só `SUPER_ADMIN`.
Paginação padrão do contrato (`pagina`, `tamanho` ≤ 100; resposta `{ itens, total,
pagina, tamanho }`).

| Método e rota | Acesso | Corpo / query | Resposta |
|---|---|---|---|
| `GET /v1/plataforma/painel` | L | `de`, `ate` (ISO) | 200 `PainelResposta` |
| `GET /v1/plataforma/provedores` | L | — | 200 `{ itens: ProvedorPlataformaResposta[] }` |
| `GET /v1/plataforma/provedores/{id}` | L | — | 200 `ProvedorPlataformaResposta` |
| `PATCH /v1/plataforma/provedores/{id}` | E | `{ ativo?, prioridade? (1..100) }` | 200 `ProvedorPlataformaResposta` |
| `PUT /v1/plataforma/provedores/{id}/credenciais` | E | `{ credenciais: { ...campos do provedor (005) } }` | 200 `{ credenciaisConfiguradas: true, credenciaisAtualizadasEm }` |
| `POST /v1/plataforma/provedores/{id}/saldo/atualizar` | E | — | 202 `{ solicitadoEm }` |
| `GET /v1/plataforma/precos-niveis` | L | — | 200 `{ itens: [{ nivel, precoCentavos \| null, atualizadoEm, atualizadoPor }] }` |
| `PUT /v1/plataforma/precos-niveis/{nivel}` | E | `{ precoCentavos }` | 200 item |
| `DELETE /v1/plataforma/precos-niveis/{nivel}` | E | — | 204 |
| `GET /v1/plataforma/precos-landing` | L | — | 200 `{ itens: [{ prazoHoras, precoCentavos, atualizadoEm, atualizadoPor }] }` |
| `PUT /v1/plataforma/precos-landing/{prazoHoras}` | E | `{ precoCentavos }` | 200 item |
| `GET /v1/plataforma/cotacao-dolar` | L | — | 200 `{ valor: "5.4321", referenciaEm, atualizadaEm, atualizadaPor, desatualizada }` |
| `PUT /v1/plataforma/cotacao-dolar` | E | `{ valor: "5.4321", referenciaEm: "2026-12-03" }` | 200 cotação |
| `GET /v1/plataforma/organizacoes` | L | `busca`, `status` | 200 paginado `OrganizacaoPlataformaResumo` |
| `GET /v1/plataforma/organizacoes/{id}` | L | — | 200 `OrganizacaoPlataformaDetalhe` |
| `POST /v1/plataforma/organizacoes/{id}/bloquear` | E | `{ motivo }` | 200 detalhe |
| `POST /v1/plataforma/organizacoes/{id}/desbloquear` | E | `{ motivo }` | 200 detalhe |
| `GET /v1/plataforma/organizacoes/{id}/carteira/lancamentos` | L | `tipo`, `de`, `ate` | 200 paginado |
| `POST /v1/plataforma/organizacoes/{organizacaoId}/carteira/ajustes` | E + `Idempotency-Key` | `{ valorCentavos, motivo }` | 201 `{ lancamentoId, saldoDisponivelCentavos, saldoReservadoCentavos }` |
| `GET /v1/plataforma/usuarios` | L | `busca`, `status`, `perfilPlataforma` | 200 paginado `UsuarioPlataformaResumo` |
| `GET /v1/plataforma/usuarios/{id}` | L | — | 200 `UsuarioPlataformaDetalhe` |
| `POST /v1/plataforma/usuarios/{id}/bloquear` | E | `{ motivo }` | 200 detalhe |
| `POST /v1/plataforma/usuarios/{id}/desbloquear` | E | `{ motivo }` | 200 detalhe |
| `GET /v1/plataforma/pedidos` | L | `organizacaoId`, `status`, `nivel`, `provedorId`, `de`, `ate` | 200 paginado `PedidoPlataformaResumo` |
| `GET /v1/plataforma/pedidos/{id}` | L | — | 200 `PedidoPlataformaDetalhe` |
| `POST /v1/plataforma/organizacoes/{organizacaoId}/pedidos/{pedidoId}/estornos` | E + `Idempotency-Key` | `{ valorCentavos, motivo }` | 201 `{ lancamentoId, valorEstornadoTotalCentavos, saldoDisponivelCentavos }` |
| `GET /v1/plataforma/recargas` | L | `organizacaoId`, `status`, `de`, `ate` | 200 paginado |
| `GET /v1/plataforma/landings` | L | `organizacaoId`, `status`, `slug` | 200 paginado |
| `GET /v1/plataforma/landings/{id}` | L | — | 200 detalhe (conteúdo, publicações, URL) |
| `POST /v1/plataforma/landings/{id}/retirar` | E | `{ motivo }` | 200 detalhe |
| `GET /v1/plataforma/auditoria` | L | `acao`, `organizacaoId`, `atorId`, `recursoTipo`, `recursoId`, `de`, `ate` | 200 paginado |

`PainelResposta`:

```json
{
  "periodo": { "de": "2026-11-03T03:00:00.000Z", "ate": "2026-12-03T03:00:00.000Z" },
  "financeiro": {
    "receitaPedidosCentavos": 1250000, "receitaLandingsCentavos": 42000, "estornosCentavos": 3900,
    "receitaLiquidaCentavos": 1288100, "custoProvedoresCentavos": 610000,
    "margemCentavos": 636100, "margemBps": 5088,
    "ajustesCreditoCentavos": 5000, "ajustesDebitoCentavos": 0
  },
  "pedidos": { "total": 1100, "concluidos": 950, "expirados": 90, "cancelados": 40, "emAndamento": 20 },
  "recargas": { "quantidade": 210, "valorCentavos": 2100000 },
  "provedores": [
    { "id": "0193...", "identificador": "SMS24H", "nome": "sms24h", "ativo": true, "foraDoRoteamentoAte": null,
      "tentativas": 600, "sucessos": 540, "taxaEntregaBps": 9000, "tempoMedioAteCodigoSegundos": 48,
      "custoCentavos": 300000, "saldoCentavos": 85000, "saldoAtualizadoEm": "...", "saldoBaixo": true }
  ],
  "cotacaoDolar": { "valor": "5.4321", "referenciaEm": "2026-11-20", "desatualizada": true }
}
```

`PedidoPlataformaResumo`: `{ id, organizacao: { id, nome }, nivel, status,
precoCentavos, valorCapturadoCentavos, estornadoCentavos, custoCentavos, margemCentavos,
provedorFinal: { id, nome } | null, tentativas, criadoEm, finalizadoEm }`.

**Erros:** `PLATAFORMA_ACESSO_NEGADO` (403), `PLATAFORMA_SOMENTE_LEITURA` (403),
`IDENTIDADE_SEGUNDO_FATOR_OBRIGATORIO` (403; o mesmo código da 003, se ela já o tiver),
`PLATAFORMA_USUARIO_PROTEGIDO` (422), `PLATAFORMA_MOTIVO_OBRIGATORIO` (400),
`PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE` (422), `PLATAFORMA_ESTORNO_INVALIDO` (422, com
`maximoEstornavelCentavos` no `detail`), `PLATAFORMA_PERIODO_INVALIDO` (400),
`PLATAFORMA_COTACAO_INVALIDA` (400), `PLATAFORMA_PRECO_INVALIDO` (400),
`PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA`, `PLATAFORMA_USUARIO_NAO_ENCONTRADO`,
`PLATAFORMA_PEDIDO_NAO_ENCONTRADO`, `PLATAFORMA_PROVEDOR_NAO_ENCONTRADO`,
`PLATAFORMA_LANDING_NAO_ENCONTRADA` (404), `ORGANIZACAO_BLOQUEADA` (403, usado pelas
guardas da 003 e da 009; se a 003 já o definiu, é o mesmo), além de
`CARTEIRA_SALDO_INSUFICIENTE` (004), `LANDING_*` (008) e `IDEMPOTENCIA_*` (001).

**Modelo de dados:** sem tabela nova. Esta spec acrescenta:

- `usuarios`: `bloqueado_em?`, `bloqueio_motivo?` (o status `BLOQUEADO` já existe na 002).
- `organizacoes`: `bloqueada_em?`, `bloqueio_motivo?` (o status `BLOQUEADA` já existe na 002).
- Índices para as listagens globais: `auditoria (ocorrido_em)`, `auditoria (acao,
  ocorrido_em)`, `auditoria (ator_id, ocorrido_em)`; `pedidos (criado_em)` e `pedidos
  (status, criado_em)`; `tentativas (provedor_id, criado_em)`; `lancamentos (tipo,
  criado_em)`; `recargas (status, criado_em)`; `landings (status, criado_em)`, cada um no
  arquivo `prisma/schema/<modulo>.prisma` do dono (os nomes reais de tabela e coluna seguem
  o que as specs 004 a 008 definiram).

**Auditoria (ações):** `plataforma.provedor_atualizado`,
`plataforma.credenciais_provedor_atualizadas`, `plataforma.saldo_provedor_solicitado`,
`plataforma.preco_nivel_definido`, `plataforma.preco_nivel_removido`,
`plataforma.preco_landing_definido`, `plataforma.cotacao_atualizada`,
`plataforma.organizacao_bloqueada`, `plataforma.organizacao_desbloqueada`,
`plataforma.usuario_bloqueado`, `plataforma.usuario_desbloqueado`,
`carteira.ajuste_manual`, `carteira.estorno_manual`, `landing.retirada`.

**Variáveis de ambiente:** `PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS`,
`LIMITE_PLATAFORMA_POR_MINUTO`, `COTACAO_DOLAR_ALERTA_DIAS` (se a 005 já tiver variável com
o mesmo papel, usa a da 005).

### Integrações externas

Nenhuma nova. A atualização de saldo reaproveita a fila de saldo da 005 (adaptadores
falsos e provedor Simulado nos testes; nenhum provedor real é chamado).

## Dependências

- **001:** guarda de `Origin`, limitador, `@Idempotente()` (com a opção de escopo por
  parâmetro acrescentada aqui), auditoria e `ListarAuditoria`, paginação, OpenAPI.
- **002:** `ContextoRequisicao` com `perfilPlataforma`, `doisFatoresAtivo` e
  `segundoFatorVerificado`; status de usuário; `EncerrarSessoesDoUsuarioCasoDeUso`;
  comando `admin:definir-perfil`; seed com Super Admin e Suporte.
- **003:** guarda de organização que recusa organização `BLOQUEADA`; membros e perfis.
- **004:** ajuste, estorno, extrato, saldo, recargas.
- **005:** provedores, credenciais, prioridade, ativação, saldo, cotação, taxa de entrega.
- **006:** pedidos, tentativas, preços por nível.
- **007:** resumo da ativação na WABA no detalhe do pedido (`ListarAtivacoesWaba` por
  `pedidoId`, chamado como caso de uso exportado).
- **008:** landings, retirada e preços da landing.
- **009:** guarda de chave recusa organização bloqueada e criador bloqueado.
- Nenhuma dependência npm nova.

## Decisões técnicas (ADRs)

### ADR-001 — Plataforma como camada de apresentação sobre os módulos donos (atende: RF06 a RF24)
- **Contexto:** a plataforma lê e altera dados de quase todos os módulos; ler tabelas
  alheias quebra a arquitetura (skill `arquitetura`).
- **Decisão:** o módulo `administracao` só tem controladores, o painel e os dois casos de
  uso de dinheiro manual; consultas e bloqueios ficam nos módulos donos, expostos como
  casos de uso.
- **Motivo:** cada regra continua num lugar só e testável no dono. Descartado: SQL direto
  do módulo de administração em todas as tabelas (atalho que espalha regra) e um "serviço
  de admin" com dezenas de métodos.
- **Consequências:** a implementação toca vários módulos; cada caso de uso novo tem teste
  no dono.

### ADR-002 — Guarda de perfil de plataforma com 2FA e Suporte só leitura (atende: RF01 a RF03)
- **Contexto:** RF-AUT-09 exige 2FA para perfis de plataforma; RF-ADM-04 limita o Suporte.
- **Decisão:** `@ExigePerfilPlataforma(...)` em cada rota, com `SUPORTE` só nas rotas `GET`;
  sem organização ativa.
- **Motivo:** declaração explícita por rota, compatível com a falha fechada da 002.
  Descartado: deduzir leitura pelo método HTTP (frágil para rotas `POST` de leitura).
- **Consequências:** toda rota nova da plataforma precisa declarar o perfil.

### ADR-003 — Ajuste com sinal, sem saldo negativo e com teto (atende: RF25, RF26)
- **Contexto:** a skill da carteira deixou para a spec o sinal do `AJUSTE` e se ele pode
  negativar o saldo.
- **Decisão:** a entrada é `valorCentavos` com sinal; a 004 grava conforme o modelo dela;
  débito que negativaria o disponível é recusado; teto de R$ 10.000,00 por ajuste,
  configurável.
- **Motivo:** saldo negativo criaria dívida, que o produto não prevê; o teto evita erro de
  digitação com zeros a mais. Descartado: permitir saldo negativo e ajuste sem teto.
- **Consequências:** ajuste maior exige vários lançamentos (cada um auditado).

### ADR-004 — Estorno parcial ou total limitado ao capturado (atende: RF27, RF28)
- **Contexto:** RF-ADM-03 pede estorno manual com motivo; a skill diz que nunca passa do
  capturado.
- **Decisão:** estornos (um ou vários) somam no máximo o valor capturado do pedido;
  pedido sem captura não é estornável (a reserva é liberada pelo fluxo da 006).
- **Motivo:** cobre o caso real (cliente prejudicado por falha nossa) sem criar dinheiro
  do nada. Descartado: estorno só total (inflexível) e estorno sem limite.
- **Consequências:** a 004 precisa somar estornos por pedido na transação (bloqueio da
  carteira).

### ADR-005 — Escopo de idempotência pela organização-alvo na rota (atende: RF25, RF27)
- **Contexto:** o interceptor da 001 usa a organização do contexto; a plataforma não tem
  organização ativa.
- **Decisão:** opção `escopoParametro` no `@Idempotente()`; rotas de dinheiro levam
  `organizacaoId` no caminho.
- **Motivo:** reaproveita a tabela e o fluxo da 001 sem coluna nova. Descartado: escopo
  pelo usuário na coluna `organizacao_id` (dado errado na coluna) e idempotência própria
  da plataforma (duplicação).
- **Consequências:** o caso de uso confere que o pedido pertence à organização do caminho.

### ADR-006 — Bloqueio de organização por verificação a cada requisição, sem derrubar sessões (atende: RF19, RF20)
- **Contexto:** o membro de uma organização bloqueada pode ser membro de outras.
- **Decisão:** as guardas da 003 e da 009 recusam a organização `BLOQUEADA` em toda
  requisição; sessões continuam; rotinas de dinheiro seguem.
- **Motivo:** efeito imediato sem punir outras organizações do mesmo usuário. Descartado:
  encerrar as sessões de todos os membros (atinge organizações inocentes) e cancelar
  pedidos em andamento (mexe em dinheiro sem necessidade).
- **Consequências:** o bloqueio de pessoa (fraudador) é feito no usuário (RF17).

### ADR-007 — Indicadores calculados na consulta, sem tabela própria (atende: RF29, RF30)
- **Contexto:** volume inicial pequeno; tabela de indicadores exigiria rotina e
  reconciliação.
- **Decisão:** agregações SQL sobre lançamentos e tentativas, por período, com os índices
  desta spec.
- **Motivo:** fonte única, sem divergência. Descartado: visão materializada e tabela diária
  (complexidade sem volume que a justifique).
- **Consequências:** se o RNF02 deixar de ser cumprido com o crescimento, criar spec de
  agregação.

### ADR-008 — Permissões `plataforma:*` no `@ExigePermissao` existente (atende: RF01 a RF03)
- **Decisão:** em vez de um `@ExigePerfilPlataforma` novo, as rotas usam o `@ExigePermissao` da 003 com `plataforma:ler`, `plataforma:configurar`, `plataforma:financeiro` e `plataforma:moderar`; o Suporte só tem `plataforma:ler`. Sem perfil responde 403 `PLATAFORMA_ACESSO_NEGADO`, Suporte em escrita responde 403 `PLATAFORMA_SOMENTE_LEITURA`, e sem 2FA responde o código que já existe, `ACESSO_SEGUNDO_FATOR_OBRIGATORIO` (a spec citava `IDENTIDADE_SEGUNDO_FATOR_OBRIGATORIO`).
- **Motivo:** uma guarda só, com a mesma falha fechada da 002 e da 003. Descartado: segunda guarda paralela para perfis de plataforma.

### ADR-009 — Vários estornos por pedido, até o capturado (atende: RF27, RF28)
- **Decisão:** substitui a regra de um estorno por referência (ADR-004.6 e ADR-006.10 do PRD). O índice único `lancamentos_tipo_referencia_uq` vira parcial (`WHERE "tipo" <> 'ESTORNO'`); `CARTEIRA_ESTORNO_JA_REALIZADO` sai. A linha do pedido é bloqueada (`FOR UPDATE`) e a da carteira também, na mesma transação; o pedido acumula o total estornado. Passar do capturado responde `PLATAFORMA_ESTORNO_INVALIDO` com o máximo; os donos têm a mesma barreira (`PEDIDO_ESTORNO_ACIMA_DO_ESTORNAVEL`, `CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO`). `valorCentavos` é obrigatório.
- **Motivo:** o ADR-004 desta spec pede estorno parcial em mais de uma vez. Descartado: manter o índice único total (impede o segundo estorno).

### ADR-010 — Quem grava cada auditoria (atende: RF05)
- **Decisão:** os módulos donos continuam gravando a própria auditoria (`carteira.ajuste_manual`, `landing.retirada`, bloqueios de usuário e organização); a administração grava as ações `plataforma.*` que não têm dono e `carteira.estorno_manual`. Autor, IP, rastreio e motivo vão em todas.
- **Motivo:** um registro por ação, sem duplicar. Descartado: a administração auditar tudo de novo.

### ADR-011 — Custo, margem e "em andamento" no painel (atende: RF21, RF29, RF30)
- **Decisão:** o custo do provedor no período soma só as tentativas criadas no período que receberam código (`custo_brl` mais o custo adicional), e o custo do pedido segue a mesma regra. `tentativas` conta as com código e as encerradas sem código por expiração, troca ou provedor, como a taxa de entrega da 005; cancelada pelo cliente e em andamento não contam. O painel conta como em andamento `CRIADO`, `AGUARDANDO_CODIGO` e `CODIGO_RECEBIDO`; o detalhe da organização usa a definição do dono (limite de 30 pedidos: `CRIADO` e `AGUARDANDO_CODIGO`). O painel não tem `saldoBaixo`: traz `saldoCentavos` e `saldoAtualizadoEm`.
- **Motivo:** sem código o fornecedor devolve o valor (pedido cancelado aparecia com custo, e o saldo não mudou); cada número usa a regra do módulo que o define. Limite: a OnlineSim não garante a devolução; se cobrar sem código, isso aparece só no saldo dela. Alterada em 15/12/2026: antes somava todo número obtido.

### ADR-012 — Períodos e filtros (atende: RF15, RF22, RF24, RF30)
- **Decisão:** as listagens filtram por dia `AAAA-MM-DD` no fuso de São Paulo; o painel recebe datas ISO em `[de, ate)`, com padrão de 30 dias e máximo de 366. `status` de pedido e `tipo` de lançamento aceitam um valor só; o filtro `provedorId` de pedidos não foi feito.
- **Motivo:** dia é o que o operador digita; o painel precisa de faixa exata. Valor único evita `transform` no Zod.

### ADR-013 — Faixa de preço de 100 a 100 000 centavos (atende: RF11)
- **Decisão:** a plataforma usa a mesma faixa que os domínios da 006 e da 008 já validam: de 100 a 100 000 centavos. A spec dizia "1 a 100 000"; 0 e 100 001 continuam recusados.
- **Motivo:** uma faixa só em todos os módulos. Descartado: baixar o mínimo nos donos sem decisão de produto.

### ADR-014 — Provedor pelo código do catálogo e credenciais sem eco (atende: RF06 a RF09)
- **Decisão:** o `{id}` do caminho é o código do catálogo, sem diferenciar maiúsculas; a resposta traz `identificador` e `id` (id da linha ou null). O corpo de credenciais é `{ credenciais: { credencial, segredoWebhook? } }`; a resposta só diz `credenciaisConfiguradas`.
- **Motivo:** provedor ainda não configurado não tem linha, mas precisa ser configurável.

### ADR-015 — Cotação do dólar (atende: RF13, RF14)
- **Decisão:** entra com até 4 casas e data não futura; sai como o texto de 6 casas do dono, com `origem`. Sem `atualizadaEm` e `atualizadaPor`, que o dono não guarda.
- **Motivo:** o dono da cotação (005) é a fonte; não criar coluna só para a plataforma.

### ADR-016 — Motivo, ajuste e códigos de erro (atende: RF25, RF26)
- **Decisão:** motivo ausente responde `VALIDACAO_ENTRADA_INVALIDA`; vazio ou fora de 10 a 500 caracteres responde 400 `PLATAFORMA_MOTIVO_OBRIGATORIO`. Ajuste que negativaria o saldo responde `CARTEIRA_SALDO_INSUFICIENTE` (o `CARTEIRA_AJUSTE_SALDO_NEGATIVO` do dono é traduzido). O teto vem de `PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS` (padrão 1 000 000).
- **Motivo:** o critério do RF26 usa esses códigos.

### ADR-017 — Bloqueio idempotente, com colunas próprias (atende: RF17 a RF20)
- **Decisão:** `usuarios` e `organizacoes` ganham data e motivo do bloqueio, com `CHECK`s (os dois juntos, só com o status bloqueado, motivo de 10 a 500). Bloquear o que já está bloqueado não muda nada. As sessões e os desafios de 2FA do usuário são encerrados depois do commit. Organização bloqueada é recusada pela permissão da 003, pela guarda da chave da 009 e pelo host das landings da 008.
- **Motivo:** o motivo fica junto do dado; nada sai do Redis se a transação falhar.

### ADR-018 — Portas com tipos próprios e teste de contrato (atende: RF06 a RF24)
- **Decisão:** as portas da administração declaram os próprios tipos e listas de valores; `administracao.contratos.spec.ts` confere essas listas com as dos donos e com os enums do Prisma. Os donos ganharam casos de uso de leitura para a plataforma (listar, obter, resumir por período) e `PedidoResumo.valorCapturado`.
- **Motivo:** respeita a fronteira de camadas (ADR-001) e quebra o teste se um dono mudar um enum.

### ADR-019 — Formato das respostas e limite de requisições (atende: RF04, RF16, RF21)
- **Decisão:** no detalhe do pedido, `historicoTentativas` e o booleano `recebeuCodigo`, sem a chave `codigoRecebido`; o detalhe da organização traz até 100 membros mais `totalMembros`, e `bms` e a ativação da WABA vêm null com a Meta desligada. A tag OpenAPI é `plataforma`, em minúsculas. Limite próprio `plataforma` por usuário (`LIMITE_PLATAFORMA_POR_MINUTO`, padrão 60). Migração `20261207220000_administracao` gerada sem banco, com o índice parcial e quatro `CHECK`s à mão; integração escrita e não executada (Docker parado).
- **Motivo:** nenhum campo que pareça expor o código do SMS; resposta de tamanho fixo.

## Riscos e trade-offs

- Conta de Super Admin comprometida → 2FA obrigatória, auditoria de toda escrita, teto de
  ajuste, nenhuma rota de "entrar como cliente".
- Custo cobrado pelo provedor depende do registro da 005/006 (ex.: OnlineSim sem reembolso
  automático) → a definição usa o campo de cobrança da tentativa; sem ele, aproxima pelas
  tentativas com código e a diferença aparece no saldo do provedor.
- Busca por nome com `ILIKE` pode ficar lenta com muitos usuários → RNF01 medido; índice de
  trigramas fica para quando o volume pedir.

## Critérios de aceitação

- [ ] (RF01, RF02) Usuário sem perfil recebe 403 `PLATAFORMA_ACESSO_NEGADO` em
      `GET /v1/plataforma/painel`; Super Admin sem 2FA recebe 403
      `IDENTIDADE_SEGUNDO_FATOR_OBRIGATORIO`; com 2FA verificada, 200.
- [ ] (RF03) Suporte recebe 200 em todas as rotas `GET` e 403 `PLATAFORMA_SOMENTE_LEITURA`
      em `PATCH /v1/plataforma/provedores/{id}`, sem alteração no banco.
- [ ] (RF04) O `openapi.json` não tem nenhuma rota de plataforma que crie sessão ou troque
      organização (teste sobre o documento exportado).
- [ ] (RF05) Cada rota de escrita gera um registro de auditoria com autor, IP e motivo
      (teste parametrizado).
- [ ] (RF06, RF08) A listagem de provedores não contém nenhum campo de credencial; depois de
      gravar credenciais, a resposta só traz `credenciaisConfiguradas: true` e o valor
      gravado está cifrado.
- [ ] (RF07) Desativar um provedor faz o roteamento da 005 deixar de escolhê-lo no pedido
      seguinte (integração com o provedor Simulado e um segundo provedor falso).
- [ ] (RF09) `POST .../saldo/atualizar` enfileira um job na fila de saldo da 005.
- [ ] (RF10, RF11, RF12) Definir o preço do Gold vale para o pedido seguinte e não muda o
      preço de um pedido já criado; remover o preço do Bronze faz a compra Bronze ser
      recusada pela 006; preço 0 ou 100 001 responde 400.
- [ ] (RF13, RF14) Cotação `"5.43215"` (5 casas) ou com data futura responde 400; cotação
      com referência de 8 dias atrás aparece com `desatualizada: true` (relógio falso).
- [ ] (RF15, RF16) Busca de organização por documento só com dígitos encontra a
      organização; o detalhe mostra o documento mascarado; o detalhe do usuário não contém
      hash de senha nem segredo de 2FA.
- [ ] (RF17) Bloquear usuário apaga as sessões dele no Redis e o próximo uso do cookie
      responde 401; desbloquear permite novo login.
- [ ] (RF18) Bloquear a si mesmo ou outro Super Admin responde 422
      `PLATAFORMA_USUARIO_PROTEGIDO`.
- [ ] (RF19) Com a organização bloqueada, `GET /v1/pedidos` do membro responde 403
      `ORGANIZACAO_BLOQUEADA`, a chave de API dela responde 403 e a landing publicada dela
      responde 404 no host das landings.
- [ ] (RF20) Pedido em andamento de organização bloqueada expira e libera a reserva
      normalmente (integração).
- [ ] (RF21) O detalhe do pedido traz tentativas com provedor e custo e a margem calculada;
      não contém `codigoRecebido` nem texto do SMS.
- [ ] (RF22) Extrato da organização filtrado por `AJUSTE` traz só ajustes.
- [ ] (RF23) Retirar landing pela plataforma muda o status para `RETIRADA` e grava
      `landing.retirada` com o motivo.
- [ ] (RF24) Filtro de auditoria por `acao=carteira.ajuste_manual` e período devolve só esses
      registros, do mais recente para o mais antigo.
- [ ] (RF25) Ajuste de +5000 com motivo cria um lançamento `AJUSTE`, aumenta o disponível em
      5000 e grava a auditoria na mesma transação; repetir com a mesma `Idempotency-Key`
      devolve a mesma resposta sem novo lançamento (integração).
- [ ] (RF26) Ajuste de −10 000 com disponível de 5000 responde 422
      `CARTEIRA_SALDO_INSUFICIENTE`; ajuste de 1 000 001 responde
      `PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE`; motivo com 5 caracteres responde 400.
- [ ] (RF27, RF28) Estorno de 500 num pedido capturado de 1300 cria `ESTORNO` de 500; um
      segundo de 900 responde `PLATAFORMA_ESTORNO_INVALIDO` com máximo 800; pedido expirado
      sem captura responde o mesmo erro; pedido de outra organização no caminho responde
      404.
- [ ] (RF29, RF30) Com uma massa conhecida (2 pedidos capturados de 1300 e 1900, custos 600
      e 800, uma landing de 1500, um estorno de 300 num desses pedidos), o painel devolve receita de pedidos
      3200, landings 1500, estornos 300, custo 1400, margem 1500 e `margemBps` 4687;
      período de 367 dias responde 400 `PLATAFORMA_PERIODO_INVALIDO`.

## Plano de implementação

1. Guarda `PerfilPlataformaGuarda` e decorator `@ExigePerfilPlataforma`, integrados à falha
   fechada da 002; testes.
2. Opção `escopoParametro` no `@Idempotente()` da 001; testes.
3. Colunas de bloqueio e índices nos arquivos Prisma dos donos; migração local.
4. `identidade`: listar/detalhar usuários da plataforma, bloquear/desbloquear com
   encerramento de sessões; testes.
5. `organizacoes`: listar/detalhar, bloquear/desbloquear; conferir que a guarda da 003 e a
   da 009 recusam `BLOQUEADA`; testes.
6. Controladores de provedores, preços (níveis e landing) e cotação, ligados à 005, 006 e
   008; auditoria; testes.
7. `pedidos`, `carteira`, `pagamentos`, `landings`, `auditoria`: casos de uso de consulta da
   plataforma; controladores; testes.
8. `AjustarSaldoManualmente` e `EstornarPedidoManualmente` com testes unitários (100%) e de
   integração (idempotência, concorrência com bloqueio da carteira).
9. Resumos por período nos donos e `ObterPainelIndicadores`; teste de integração com massa
   conhecida.
10. OpenAPI (tag "Plataforma"), `pnpm openapi:exportar`, `pnpm check` e
    `pnpm test:integration`.

## Skills relacionadas

- `.agents/skills/seguranca/` — perfis de plataforma, Suporte só leitura, sem "entrar como
  cliente", mascaramento.
- `.agents/skills/carteira-financeiro/` — ajuste e estorno manuais, idempotência, 100% de
  cobertura.
- `.agents/skills/autenticacao-organizacoes/` — bloqueio de usuário e organização,
  encerramento de sessões.
- `.agents/skills/provedores-roteamento/` — ativação, prioridade, saldo, taxa de entrega.
- `.agents/skills/arquitetura/` — consumo de outros módulos por casos de uso exportados.
- `.agents/skills/database/` — índices das listagens e agregações.
- `.agents/skills/logs-erros/`, `.agents/skills/convencoes/`.
- `.agents/skills/tecnologias/nestjs/`, `tecnologias/prisma/`, `tecnologias/postgresql/`,
  `tecnologias/jest/`, `tecnologias/testcontainers/`.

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
