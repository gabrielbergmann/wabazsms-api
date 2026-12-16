# Spec 007 — Integração com a Meta: BMs, WABAs e ativação do número na WABA

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`) e os referencia.

| Campo | Valor |
|-------|-------|
| ID | 007 |
| Slug | `meta-waba` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-15 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Permitir que o Admin conecte as BMs da organização pelo Login do Facebook para Empresas
(sem informar número de telefone, várias BMs de uma vez), acompanhe BMs, WABAs e números (status, qualidade e limites) num só lugar e, ao
comprar um número, ative-o direto numa WABA sem copiar o código (HU03, HU07 do PRD;
RF-META-01 a RF-META-08).

## Contexto

O pedido de número (spec 006) já entrega o número e o código na tela e aceita, de forma
opcional, `ativacaoWaba: { wabaId, nomeExibicao }` como ponto de extensão. Esta spec
implementa esse ponto: o módulo `meta` (`src/modulos/meta`) guarda a conexão com a Meta,
sincroniza os dados e conduz a ativação como máquina de estados persistida. As decisões
provisórias DP-04 (PIN), DP-11 (conexão da BM e recurso desativado sem credenciais),
DP-12 (permissão `whatsapp_business_messaging`) e DP-22 (sincronização a cada 6 h)
resolvem as questões abertas. O guia `../wabazsms-docs/guias/integracoes/meta-whatsapp.md`
(Graph API v27.0, conferido em 02/12/2026) é a fonte de endpoints, campos e erros.

Não existe credencial real da Meta nesta máquina e a constituição proíbe chamar a Meta com
credencial real: o adaptador real é escrito contra o guia e testado só contra um servidor
HTTP falso local.

## Escopo

**Dentro do escopo**
- Situação da integração para o app (`GET /v1/meta/configuracao`), com o
  recurso desativado quando as credenciais da Meta não estão configuradas (DP-11, DP-16).
- Conexão de BMs pelo Login do Facebook para Empresas (variação "Geral", token de usuário):
  o Admin marca na Meta as BMs e as contas do WhatsApp; a API troca o `code` pelo token no
  servidor, lê as BMs e WABAs marcadas e grava o token cifrado (AES-256-GCM).
- Reautorização (refazer o login) e marcação automática de BM que exige reautorização.
- Sincronização de BMs, WABAs e números: rotina a cada 6 h e sob demanda.
- Leitura de status, qualidade, nome de exibição, saúde e limite de mensagens.
- Desconexão de BM, apagando o token e os dados sincronizados.
- Ativação do número do pedido na WABA (adicionar, pedir código, aguardar código do
  provedor, confirmar, registrar com PIN), com mensagens simples para erros da Meta.
- PIN de duas etapas gerado pela plataforma, cifrado e exibido ao Admin sob demanda (DP-04).
- Webhook da Meta (`GET` de verificação e `POST` com `X-Hub-Signature-256`).
- Notificações no app e auditoria das ações.
- Adaptador real da Graph API (`fetch` nativo) e testes com servidor HTTP falso.

**Fora do escopo**
- Envio de mensagens, modelos, cobrança de conversas e pedido de aumento de limite (PRD,
  Escopo).
- Troca de nome de exibição, troca de PIN, `deregister` e exclusão de número na Meta.
- Cadastro incorporado do WhatsApp (Embedded Signup): exige um número de telefone para
  conectar (ADR-019).
- Ativação na WABA pela API pública (spec 009): só pelo app nesta versão.
- Adaptador simulado da Meta para o ambiente local: sem credenciais, o recurso aparece
  desativado (DP-16).
- Telas do app (repositório `wabazsms-app`).
- ID de WAAC (coluna `waac_id` existe, mas fica nula até a fase 2 do novo modelo de contas
  da Meta).
- Exibir a data de vencimento do token (cerca de 60 dias): ao vencer, o RF11 avisa.

## Histórias de usuário

- **HU01** — Como Admin, quero conectar as BMs da minha organização pelo login oficial da
  Meta, escolhendo quais BMs e contas do WhatsApp liberar e sem precisar de um número, para
  usá-las no WabazSMS sem compartilhar senha. (PRD HU03, HU07)
- **HU02** — Como Admin ou Operador, quero ver BMs, WABAs e números com status, qualidade
  e limites, para acompanhar a operação num só lugar. (PRD HU07)
- **HU03** — Como Admin ou Operador, quero comprar um número e já ativá-lo numa WABA com
  um nome de exibição, para não copiar e colar o código na Meta. (PRD HU03)
- **HU04** — Como Admin, quero ser avisado quando uma BM exigir reautorização e poder
  reautorizá-la, para não ter ativações falhando sem explicação.
- **HU05** — Como Admin, quero desconectar uma BM e ter os tokens apagados, para revogar
  o acesso do WabazSMS.
- **HU06** — Como Admin, quero ver o PIN de duas etapas do número ativado, para registrar
  o número de novo se a Meta pedir.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin da organização | Conecta, reautoriza, desconecta BM; vê PIN; tudo que o Operador faz |
| Operador da organização | Vê BMs, WABAs e números; pede sincronização; compra com ativação na WABA |
| Financeiro | Sem acesso a esta feature (matriz de permissões, DP-08) |
| Meta (Graph API e webhooks) | Emite o token, registra números, avisa mudanças por webhook |
| Provedor de números (via spec 006) | Recebe o SMS que a Meta envia ao número |

## Requisitos Funcionais (EARS)

**Configuração e conexão**

- **RF01** (HU01) — O sistema DEVE informar ao app, em `GET /v1/meta/configuracao`, se a
  integração com a Meta está habilitada. _(ubíquo)_
- **RF02** (HU01) — SE as variáveis `META_APP_ID`, `META_APP_SECRET` e `META_CONFIG_ID`
  não estiverem todas configuradas, ENTÃO o sistema DEVE responder a toda rota de Meta
  (exceto a de configuração) e a todo pedido com `ativacaoWaba` com o erro
  `META_INTEGRACAO_DESATIVADA`, e responder 404 ao webhook da Meta. _(indesejado)_
- **RF03** (HU01) — QUANDO o Admin iniciar a conexão, o sistema DEVE criar um `state`
  aleatório de uso único, válido por 10 min e preso ao usuário e à organização ativa, e
  devolver a URL do login da Meta com `client_id`, `config_id`, `redirect_uri`, `state` e
  `response_type=code`. _(evento)_
- **RF03a** (HU01) — QUANDO o app enviar o `code` e o `state` do retorno, o sistema DEVE
  consumir o `state`, trocar o `code` pelo token servidor a servidor, conferir no
  `debug_token` que o token é válido e é deste app, trocá-lo pelo de longa duração quando
  ele tiver vencimento, ler as BMs e WABAs marcadas, gravar cada BM com o token cifrado e as
  WABAs dela na organização ativa, enfileirar a sincronização de cada BM e registrar a
  auditoria `meta.bm_conectada`. _(evento)_
- **RF03b** (HU01) — QUANDO a Meta omitir a lista de BMs ou de WABAs permitidas (o Admin
  escolheu "todas"), o sistema DEVE usar todas as BMs do usuário ou todas as WABAs das BMs
  lidas. _(evento)_
- **RF03c** (HU01) — QUANDO uma WABA marcada não pertencer a nenhuma BM marcada, o sistema
  DEVE deixá-la de fora e informar a quantidade na resposta; BM sem WABA DEVE ser gravada
  mesmo assim. _(evento)_
- **RF04** (HU01) — SE o `state` não existir, estiver vencido ou for de outro usuário ou
  organização, ENTÃO o sistema DEVE responder `META_CONEXAO_EXPIRADA`; SE o `code` ou o
  token for recusado, `META_CODIGO_INVALIDO`; SE faltar `business_management` ou
  `whatsapp_business_management`, `META_PERMISSAO_NAO_CONCEDIDA`; SE nenhuma BM for marcada,
  `META_NENHUMA_BM`; SE houver mais de 100, `META_BMS_DEMAIS`; sempre sem gravar
  nada. _(indesejado)_
- **RF04a** (HU01) — SE a Meta recusar a lista de contas de uma das BMs, ENTÃO o sistema DEVE
  gravar a BM, manter as WABAs que ela já tinha e informar na resposta que a lista não foi
  lida. _(indesejado)_
- **RF05** (HU01, HU04) — QUANDO o login for concluído para uma BM já conectada na
  organização, o sistema DEVE substituir o token cifrado, marcar a BM como conectada,
  acrescentar as WABAs novas, apagar as que deixaram de ser marcadas (menos a que tiver
  ativação em andamento) e registrar a auditoria `meta.bm_reautorizada`. _(evento)_
- **RF06** (HU01) — O sistema NUNCA DEVE devolver ao app, gravar em log ou incluir em erro
  o token da Meta, o `appsecret_proof`, o segredo do app ou o PIN (exceto na rota de PIN
  do RF22). _(ubíquo)_

**Sincronização e leitura**

- **RF07** (HU02) — O sistema DEVE sincronizar cada BM conectada a cada
  `META_SINCRONIZACAO_INTERVALO_MS` (padrão 6 h, DP-22), atualizando nome e limite da BM,
  nome, saúde (com os motivos que a Meta der) e limite das WABAs e, para cada número, número
  exibido, nome verificado, status do nome, status de verificação, status, qualidade, plataforma, vazão, saúde e
  limite; e DEVE assinar os webhooks da WABA que ainda não os tem assinados. _(ubíquo)_
- **RF07a** (HU02) — QUANDO a sincronização encontrar na BM uma WABA que o token permite e que a
  organização ainda não tem, o sistema DEVE gravá-la nessa BM e sincronizá-la na mesma execução;
  SE a Meta recusar a permissão, a lista de WABAs ou a leitura dos números da WABA nova, ENTÃO o
  sistema DEVE deixá-la de fora e seguir com as demais, sem pedir reautorização da BM. _(evento)_
- **RF07b** (HU02) — QUANDO a sincronização de uma BM terminar, com sucesso ou com erro da Meta, o
  sistema DEVE publicar o evento SSE `meta.bm_sincronizada` com o `id` da BM. _(evento)_
- **RF08** (HU02) — QUANDO um Admin ou Operador pedir a sincronização de uma BM, o sistema
  DEVE enfileirá-la e responder 202; SE já houver sincronização dessa BM pendente ou a
  última tiver terminado há menos de `META_SINCRONIZACAO_INTERVALO_MINIMO_MS` (padrão
  60 s), ENTÃO o sistema DEVE responder 202 sem enfileirar outra. _(evento)_
- **RF09** (HU02) — QUANDO a sincronização não encontrar na Meta um número que existe no
  banco, o sistema DEVE apagar o número local. _(evento)_
- **RF10** (HU02) — O sistema DEVE listar BMs, WABAs e números da organização ativa,
  com a data da última sincronização e o último erro de sincronização em linguagem
  simples, só para Admin e Operador. _(ubíquo)_

**Reautorização e desconexão**

- **RF11** (HU04) — QUANDO uma chamada à Graph API devolver erro de token ou permissão
  (códigos `0`, `190`, `10` ou `200` a `299`) ou chegar o webhook `account_update` com
  `PARTNER_APP_UNINSTALLED`, `PARTNER_REMOVED`, `ACCOUNT_DELETED` ou `ACCOUNT_OFFBOARDED`,
  o sistema DEVE marcar a BM como `EXIGE_REAUTORIZACAO`, notificar os Admins da
  organização no app e registrar o fato no log. _(evento)_
- **RF12** (HU04) — ENQUANTO a BM estiver em `EXIGE_REAUTORIZACAO`, o sistema DEVE recusar
  novas ativações em WABAs dela com `META_BM_EXIGE_REAUTORIZACAO` e manter paradas, na
  etapa em que estão, as ativações em andamento. _(estado)_
- **RF13** (HU05) — QUANDO o Admin desconectar uma BM, o sistema DEVE tentar cancelar a
  assinatura de webhooks de cada WABA na Meta, apagar o token, a BM, as WABAs e os números
  sincronizados, registrar a auditoria `meta.bm_desconectada` e devolver o aviso de que o
  acesso só é revogado por completo removendo o app nas configurações do negócio. _(evento)_
- **RF14** (HU05) — SE a BM tiver ativação em andamento, ENTÃO o sistema DEVE recusar a
  desconexão com `META_BM_COM_ATIVACAO_EM_ANDAMENTO`. _(indesejado)_

**Ativação do número na WABA**

- **RF15** (HU03) — ONDE a organização tiver WABA conectada, QUANDO um pedido for criado
  com `ativacaoWaba`, o sistema DEVE validar, na mesma transação do pedido, que a WABA é
  da organização ativa, que a BM está `CONECTADA`, que a conta não está restrita, banida nem
  com banimento agendado (a saúde `BLOCKED` não impede, ADR-022),
  que o teto de números da BM (quando conhecido) não foi atingido e que o nome de exibição
  tem de 3 a 80 caracteres sem quebra de linha, e DEVE gravar a ativação na etapa
  `AGUARDANDO_NUMERO`. _(opcional)_
- **RF16** (HU03) — QUANDO o número do pedido for obtido, o sistema DEVE adicionar o número
  na WABA com o nome de exibição e, em seguida, pedir à Meta o envio do código por SMS em
  `pt_BR`, gravando a etapa e o horário de cada passo. _(evento)_
- **RF17** (HU03) — QUANDO o código do pedido for recebido, o sistema DEVE confirmar o código
  na Meta (só os dígitos) e, em seguida, registrar o número na Cloud API com o PIN de seis
  dígitos gerado pela plataforma. _(evento)_
- **RF17a** (HU02, HU03) — QUANDO o número for registrado, o sistema DEVE sincronizar a BM dele sem
  esperar a rotina nem um pedido do usuário, mesmo que outra sincronização da BM esteja em curso ou
  tenha acabado de terminar. _(evento)_
- **RF18** (HU03) — QUANDO o pedido trocar de provedor e receber um número novo antes de o
  código chegar, o sistema DEVE refazer as etapas de adicionar e pedir código com o novo
  número. _(evento)_
- **RF19** (HU03) — SE a Meta recusar uma etapa antes de o código ser entregue, ENTÃO o
  sistema DEVE marcar a ativação como `FALHOU` com mensagem simples e o motivo que a Meta
  informar (ADR-023), e manter o pedido no
  fluxo normal da spec 006 (o número continua na tela e, sem código, a reserva é liberada
  no fim da janela). _(indesejado)_
- **RF20** (HU03) — SE a Meta recusar a confirmação ou o registro depois de o código ser
  entregue, ENTÃO o sistema DEVE marcar a ativação como `FALHOU` com o motivo em linguagem
  simples e NÃO DEVE estornar nem liberar o valor do pedido (RF-PED-07, ADR-012). _(indesejado)_
- **RF21** (HU03) — QUANDO a Meta devolver erro transitório (código `4`, `80007`, `80008`,
  HTTP 429, HTTP 5xx ou tempo esgotado), o sistema DEVE repetir a etapa com espera
  crescente, sem passar de `META_ATIVACAO_TENTATIVAS` (padrão 5) por etapa e de 3 no
  registro (limite de 10 registros em 72 h da Meta). _(evento)_
- **RF22** (HU06) — QUANDO o Admin pedir o PIN de uma ativação registrada, o sistema DEVE
  devolver o PIN decifrado, com o aviso de que a Meta pode não exigi-lo para este número,
  e registrar a auditoria `meta.pin_visualizado`; SE a ativação não tiver PIN, ENTÃO o
  sistema DEVE responder `META_PIN_INDISPONIVEL`. _(evento)_
- **RF23** (HU03) — QUANDO a etapa de uma ativação mudar, o sistema DEVE publicar o evento
  SSE `pedido.atualizado` com o `id` do pedido e, ao concluir ou falhar, criar notificação
  no app para quem criou o pedido. _(evento)_
- **RF24** (HU03) — SE uma ativação ficar mais de `META_ATIVACAO_PRAZO_MAXIMO_MS` (padrão
  24 h) sem concluir, ou o pedido terminar sem código, ENTÃO o sistema DEVE marcá-la como
  `FALHOU` com a mensagem correspondente. _(indesejado)_

**Webhook da Meta**

- **RF25** (HU02, HU04) — QUANDO a Meta chamar `GET /v1/webhooks/meta` com
  `hub.mode=subscribe` e `hub.verify_token` igual a `META_WEBHOOK_TOKEN_VERIFICACAO`, o
  sistema DEVE responder 200 com o `hub.challenge` em texto puro; senão, 403. _(evento)_
- **RF26** (HU02, HU04) — QUANDO a Meta chamar `POST /v1/webhooks/meta`, o sistema DEVE
  validar `X-Hub-Signature-256` sobre o corpo bruto em tempo constante, descartar entregas
  repetidas por 7 dias, enfileirar o processamento e responder 200 em até 1 s. _(evento)_
- **RF27** (HU02, HU04) — SE a assinatura estiver ausente ou não conferir, ENTÃO o sistema
  DEVE responder 401, não processar e registrar aviso no log. _(indesejado)_
- **RF28** (HU02) — QUANDO o webhook trouxer `phone_number_name_update`,
  `phone_number_quality_update`, `business_capability_update`, `account_alerts` ou
  `account_update` de banimento ou restrição, o sistema DEVE atualizar os dados locais de
  todas as organizações que têm aquela WABA e, em banimento ou restrição, recusar novas
  ativações nela. _(evento)_

## Requisitos Não-Funcionais

- **RNF01** — P95 ≤ 300 ms nas rotas de leitura (`GET /v1/meta/...`) com até 50 BMs e 500
  números por organização (RNF-01 do PRD).
- **RNF02** — `POST /v1/webhooks/meta` responde em P95 ≤ 200 ms (só valida, deduplica e
  enfileira).
- **RNF03** — Toda chamada à Graph API tem tempo limite de `META_HTTP_TEMPO_LIMITE_MS`
  (padrão 10 000 ms), leva `appsecret_proof` e a versão `META_GRAPH_VERSAO` (padrão
  `v27.0`) na URL.
- **RNF04** — Token da Meta e PIN cifrados com AES-256-GCM pela criptografia da 001
  (RNF-05); o log mascara URL com query, `access_token`, `appsecret_proof`, `pin` e
  `codigoRecebido` (RNF-10).
- **RNF05** — Sincronização faz no máximo 3 chamadas por WABA por execução (BM, WABA,
  números), mais duas na primeira vez (leitura de teste e assinatura dos webhooks), abaixo do limite de 200 chamadas por hora por WABA da Meta.
  Por BM, são mais três: permissões do token, WABAs próprias e WABAs de clientes (RF07a).
- **RNF05a** — A conexão lê até 5 BMs da Meta ao mesmo tempo (3 chamadas por BM).
- **RNF06** — Limite de requisições: política nova `meta` do limitador da 001
  (`@LimitarRequisicoes('meta')`, variável `LIMITE_META_POR_MINUTO`, padrão 10 por minuto
  por organização) na conexão e na sincronização sob demanda.
- **RNF07** — Do evento `pedido.codigo_recebido` ao início da confirmação na Meta: P95 ≤ 5 s.
- **RNF08** — Cobertura ≥ 80% no módulo; 100% na entidade `AtivacaoWaba` (máquina de
  estados) e no tradutor de erros da Meta.

## Design técnico

Módulo `src/modulos/meta`, Clean Architecture (skill `arquitetura`).

- **Domínio:** entidades `BmMeta`, `WabaMeta`, `NumeroWaba`, `AtivacaoWaba` (máquina de
  estados com as transições abaixo); objeto de valor `NomeExibicao`; `MetaErros` (catálogo);
  `TradutorErroMeta` (código da Meta → `ErroDominio` com mensagem simples e indicação
  `transitorio`, `exigeReautorizacao`).
- **Aplicação (um caso de uso por classe):** `ObterConfiguracaoMeta`,
  `IniciarConexaoMeta`, `ConectarBms` (também reautoriza), `ListarBms`, `ListarWabas`, `ListarNumerosWaba`,
  `SolicitarSincronizacaoBm`, `SincronizarBm`, `AgendarSincronizacoes`, `DesconectarBm`,
  `MarcarBmExigeReautorizacao`, `PrepararAtivacaoWaba` (chamado pela 006 dentro da
  transação do pedido), `AvancarAtivacaoWaba` (executa a próxima etapa conforme o estado,
  idempotente), `VarrerAtivacoesPendentes`, `ObterAtivacaoWaba`, `ListarAtivacoesWaba`,
  `VerPinAtivacao`, `ProcessarWebhookMeta`.
- **Portas:** `MetaGraphPorta` (operações abaixo), repositórios (`BmMetaRepositorio`,
  `WabaMetaRepositorio`, `NumeroWabaRepositorio`, `AtivacaoWabaRepositorio`),
  `TentativaConexaoMetaPorta` (`state` no Redis),
  `PedidosConsultaPorta` (lê do módulo `pedidos` o estado, o número, o código recebido e o
  horário de fim da janela de um pedido, por caso de uso exportado pela 006), e as portas
  transversais da 001 (`Cifrador`, `GeradorId`, `Relogio`, `RegistradorAuditoria`,
  `PublicadorEventos`, hub SSE) e da 003 (`CriarNotificacao`).
- **Infraestrutura:** `MetaGraphAdaptador` (HTTP com `fetch` nativo, Zod nas respostas),
  repositórios Prisma, processadores BullMQ, `ValidadorAssinaturaMeta`.
- **Apresentação:** `MetaControlador` (`/v1/meta`), `MetaWebhookControlador`
  (`/v1/webhooks/meta`, sem sessão, sem guarda de `Origin`, com corpo bruto).

### Operações da `MetaGraphPorta` (conferidas no guia)

| Operação | Chamada Graph API |
|---|---|
| `urlLogin(estado)` | (não chama) `https://www.facebook.com/{versao}/dialog/oauth?client_id&config_id&redirect_uri&state&response_type=code` |
| `trocarCodigoPorToken(codigo)` | `GET /{versao}/oauth/access_token?client_id&client_secret&redirect_uri&code` |
| `inspecionarToken(token)` | `GET /{versao}/debug_token?input_token&access_token={app}\|{segredo}` |
| `alongarToken(token)` | `GET /{versao}/oauth/access_token?grant_type=fb_exchange_token&client_id&client_secret&fb_exchange_token` |
| `listarBms(token)` | `GET /me/businesses?fields=id,name` (paginado) |
| `listarWabasDaBm(token, metaBmId, origem)` | `GET /{bm}/owned_whatsapp_business_accounts` ou `/client_whatsapp_business_accounts` (paginado) |
| `lerBm(token, metaBmId)` | `GET /{bm}?fields=id,name,whatsapp_business_manager_messaging_limit` |
| `lerWaba(token, metaWabaId)` | `GET /{waba}?fields=id,name,health_status,whatsapp_business_manager_messaging_limit` |
| `assinarWebhooks(token, metaWabaId)` | `POST /{waba}/subscribed_apps` |
| `cancelarAssinaturaWebhooks(token, metaWabaId)` | `DELETE /{waba}/subscribed_apps` |
| `listarNumeros(token, metaWabaId)` | `GET /{waba}/phone_numbers?fields=verified_name,display_phone_number,quality_rating,name_status,new_name_status,code_verification_status,status,platform_type,throughput,health_status,whatsapp_business_manager_messaging_limit` |
| `adicionarNumero(token, metaWabaId, numeroCompleto, nomeExibicao)` | `POST /{waba}/phone_numbers` (`cc: "55"`, `phone_number` em E.164 sem o `+`, como `5511988427301`, `verified_name`; ADR-023) |
| `pedirCodigo(token, metaNumeroId)` | `POST /{numero}/request_code` (`code_method: "SMS"`, `language: "pt_BR"`) |
| `confirmarCodigo(token, metaNumeroId, digitos)` | `POST /{numero}/verify_code` (`code`) |
| `registrarNumero(token, metaNumeroId, pin)` | `POST /{numero}/register` (`messaging_product: "whatsapp"`, `pin`) |

`name` de BM e de WABA não está no guia: o adaptador pede o campo, aceita a ausência
(grava nulo) e a implementação confere na referência oficial citada no guia. Respostas
são validadas com Zod tolerante a campos extras; campo de status desconhecido é gravado
como texto e exibido como "desconhecido", nunca como sucesso.

### Máquina de estados da ativação

```text
AGUARDANDO_NUMERO --(numero obtido)--> NUMERO_ADICIONADO --> CODIGO_SOLICITADO
CODIGO_SOLICITADO --(codigo recebido no pedido)--> CODIGO_RECEBIDO --> CODIGO_CONFIRMADO --> REGISTRADO
NUMERO_ADICIONADO | CODIGO_SOLICITADO --(numero novo no pedido)--> AGUARDANDO_NUMERO (refaz)
qualquer etapa nao final --(erro permanente | prazo | pedido sem codigo)--> FALHOU
```

- `status`: `EM_ANDAMENTO` (etapas não finais), `CONCLUIDA` (`REGISTRADO`), `FALHOU`.
- Erro `136024` em `request_code` (número já verificado) avança direto para
  `CODIGO_CONFIRMADO`; erro `2388012` em `adicionarNumero` (número já existe na WABA)
  busca o id do número na listagem da WABA e segue.
- O PIN é gerado (6 dígitos, gerador criptográfico) e gravado cifrado **antes** da chamada
  de registro, para que a repetição use o mesmo PIN.
- A extração dos dígitos do código (`123-830` → `123830`) fica no domínio.

### Sequência da ativação

1. `CriarPedido` (006) chama `PrepararAtivacaoWaba` na mesma transação: valida (RF15) e grava
   `ativacoes_waba` em `AGUARDANDO_NUMERO`.
2. O módulo `meta` assina os eventos `pedido.numero_obtido`, `pedido.codigo_recebido`,
   `pedido.cancelado` e `pedido.expirado` (006) e, para pedidos com ativação, enfileira
   `avancar-ativacao` na fila `meta-ativacao` com `jobId` `ativacao-<ativacaoId>-<etapa>`.
3. `AvancarAtivacaoWaba` bloqueia a linha da ativação, lê o estado do pedido pela
   `PedidosConsultaPorta`, executa só a próxima etapa, grava etapa e horário, publica o SSE
   e, se ainda houver etapa executável, enfileira a próxima. Chamadas à Meta ficam fora de
   transação aberta: grava "etapa em execução", chama a Meta, grava o resultado.
4. `VarrerAtivacoesPendentes` roda a cada `META_ATIVACAO_VARREDURA_MS` (padrão 60 s, Job
   Scheduler) e reenfileira ativações `EM_ANDAMENTO` paradas há mais de 2 min com BM
   `CONECTADA`, e aplica o RF24. Cobre eventos perdidos entre o commit e o enfileiramento.
5. `pedido.cancelado` ou `pedido.expirado` sem código → `FALHOU`
   (`META_ATIVACAO_PEDIDO_SEM_CODIGO`).

### Sincronização

Fila `meta-sincronizacao`. `AgendarSincronizacoes` (Job Scheduler, `every`
`META_SINCRONIZACAO_INTERVALO_MS`) enfileira `sincronizar-bm` por BM `CONECTADA` com
`jobId` `sincronizar-bm-<bmId>`. `SincronizarBm` chama `lerBm`, inclui as WABAs novas
(`inspecionarToken` e `listarWabasDaBm`, RF07a) e, para cada WABA, chama `lerWaba` e
`listarNumeros`, gravando tudo numa transação por WABA. Erro de token → RF11. Outro
erro → grava `erroSincronizacao` (mensagem simples) e lança para a retentativa (3
tentativas, exponencial a partir de 30 s). O registro do número (RF17a) enfileira o mesmo job com
`jobId` `sincronizar-bm-<bmId>-<ativacaoId>`. No fim, publica `meta.bm_sincronizada` (RF07b).

### Webhook

`MetaWebhookControlador` usa o corpo bruto: a aplicação é criada com `rawBody: true` (guia `nestjs.md`; se a spec 004 já o habilitou para o webhook do Mercado Pago, reaproveita). Envelope esperado:
`{ object: "whatsapp_business_account", entry: [{ id: <id da WABA>, changes: [{ field, value }] }] }`
(formato do guia "Create a webhook endpoint"; conferir na implementação). Deduplicação:
`SET NX` no Redis da chave `meta-webhook:<sha256 do corpo>` com TTL de 7 dias (o guia
indica que a Meta reenvia por até 7 dias e não assina carimbo de tempo). Fila
`meta-webhooks`, `jobId` `meta-webhook-<sha256>`. `ProcessarWebhookMeta` trata por
`field`:

| `field` | Ação |
|---|---|
| `account_update` | `PARTNER_APP_INSTALLED`: só log. `PARTNER_APP_UNINSTALLED`, `PARTNER_REMOVED`, `ACCOUNT_DELETED`, `ACCOUNT_OFFBOARDED`: RF11. `DISABLED_UPDATE` e `ACCOUNT_RESTRICTION`: grava `situacaoConta` da WABA (`BANIDA`, `RESTRITA`, `BANIMENTO_AGENDADO`), recusa ativações. `ACCOUNT_RECONNECTED` ou `REINSTATE`: volta a `NORMAL` |
| `phone_number_name_update` | Atualiza nome solicitado, `decisao` e `motivoRecusa` (texto simples) do número |
| `phone_number_quality_update` | Atualiza limite exibido (`max_daily_conversations_per_business`) |
| `business_capability_update` | Atualiza limite da BM e teto de números (`maxNumeros`) |
| `account_alerts` | Grava o último alerta na WABA (tipo e data) |
| outro | Ignora com log `info` |

### Contratos (API / dados)

Todas as rotas `/v1/meta/*` exigem sessão (002), organização ativa e permissão (003).
Permissões nomeadas (nomes propostos; se a 003 já definiu outros para o mesmo papel, use
os da 003): `meta.ler` (Admin, Operador), `meta.gerenciar` (Admin). Rotas que alteram
estado passam pela guarda de `Origin` (001).

| Método e rota | Permissão | Resposta |
|---|---|---|
| `GET /v1/meta/configuracao` | sessão | 200 `{ habilitado }` |
| `POST /v1/meta/conexoes/inicio` | `meta.gerenciar` | 201 `{ url }` (login da Meta) |
| `POST /v1/meta/conexoes` | `meta.gerenciar` | 201 `ConexaoMetaResposta` |
| `GET /v1/meta/bms` | `meta.ler` | 200 `{ itens: BmResposta[] }` |
| `GET /v1/meta/bms/{id}` | `meta.ler` | 200 `BmResposta` com `wabas` |
| `POST /v1/meta/bms/{id}/sincronizar` | `meta.ler` | 202 `{ sincronizacaoSolicitadaEm }` |
| `DELETE /v1/meta/bms/{id}` | `meta.gerenciar` | 200 `{ desconectadaEm, aviso }` |
| `GET /v1/meta/wabas` | `meta.ler` | 200 `{ itens: WabaResposta[] }` (filtro `disponivelParaAtivacao=true`) |
| `GET /v1/meta/wabas/{id}/numeros` | `meta.ler` | 200 `{ itens: NumeroWabaResposta[] }` |
| `GET /v1/meta/ativacoes` | `meta.ler` | 200 paginado; filtros `pedidoId`, `status` |
| `GET /v1/meta/ativacoes/{id}` | `meta.ler` | 200 `AtivacaoWabaResposta` |
| `GET /v1/meta/ativacoes/{id}/pin` | `meta.gerenciar` | 200 `{ pin, aviso }` |
| `GET /v1/webhooks/meta` | pública | 200 texto do desafio |
| `POST /v1/webhooks/meta` | pública + assinatura | 200 `{ recebido: true }` |

A Meta devolve o navegador para `APP_URL/integracoes/contas-meta?code&state` (ou
`?error=access_denied`), que precisa estar em "URIs de redirecionamento do OAuth válidos".

Exemplo `POST /v1/meta/conexoes` (esquema `.strict()`: `codigo` 1..4096, `estado` 1..128):

```json
{ "codigo": "AQB...", "estado": "kJ3..." }
```

`ConexaoMetaResposta`:

```json
{
  "conexoes": [
    {
      "bm": { "id": "0193...", "metaBmId": "1234567890", "nome": "Atlas", "status": "CONECTADA",
              "limiteMensagens": null, "maxNumeros": null, "conectadaEm": "2026-12-03T12:00:00.000Z",
              "ultimaSincronizacaoEm": null, "erroSincronizacao": null },
      "wabas": [{ "id": "0193...", "metaWabaId": "108374920556231", "nome": "Atlas · Atendimento",
                  "saude": "AVAILABLE", "motivosSaude": [], "situacaoConta": "NORMAL", "limiteMensagens": "TIER_2K",
                  "disponivelParaAtivacao": true, "motivoIndisponivel": null }],
      "reautorizada": false,
      "contasLidas": true
    }
  ],
  "contasIgnoradas": 0
}
```

`motivosSaude`: `[{ entidade, codigo, descricao, solucao }]`, de `health_status.entities[].errors`
da Meta, no idioma dela; até 10 itens de até 500 caracteres por texto. `codigo` e `solucao` podem
ser nulos.

`NumeroWabaResposta`: `{ id, metaNumeroId, numeroExibicao, nomeVerificado, statusNome,
nomeSolicitado, decisaoNome, motivoRecusaNome, statusVerificacao, status, qualidade,
plataforma, vazao, saude, limiteMensagens, sincronizadoEm }` (textos da Meta preservados,
ex. `GREEN`, `APPROVED`; o app traduz para exibição).

`AtivacaoWabaResposta`:

```json
{
  "id": "0193...", "pedidoId": "0193...", "wabaId": "0193...", "nomeExibicao": "Atlas Atendimento",
  "numeroTelefone": "+5511988427310", "etapa": "CODIGO_SOLICITADO", "status": "EM_ANDAMENTO",
  "temPin": false, "erro": null,
  "etapas": { "numeroAdicionadoEm": "...", "codigoSolicitadoEm": "...", "codigoRecebidoEm": null,
              "codigoConfirmadoEm": null, "registradoEm": null, "falhouEm": null },
  "criadoEm": "...", "atualizadoEm": "..."
}
```

`erro`, quando presente: `{ codigo, mensagem }` (mensagem amigável; em recusa da Meta, seguida do motivo
que ela informou, sem segredos e com até 300 caracteres, ADR-023).

**Contrato com a spec 006 (ponto de extensão):** a 006 recebe `ativacaoWaba: { wabaId
(UUID de `meta_wabas`), nomeExibicao }` e, na transação de criação, chama
`PrepararAtivacaoWaba.executar({ organizacaoId, pedidoId, usuarioId, wabaId,
nomeExibicao })` pela porta que a 006 declarou para a extensão (se a 006 não a declarou,
esta spec cria `pedidos/aplicacao/portas/ativacao-waba.porta.ts` e a liga no módulo).
Erro de validação aborta a criação do pedido sem reservar saldo.

**Erros (código → HTTP):** `META_INTEGRACAO_DESATIVADA` (503), `META_CODIGO_INVALIDO`
(422), `META_CONEXAO_EXPIRADA` (422), `META_PERMISSAO_NAO_CONCEDIDA` (422),
`META_NENHUMA_BM` (422), `META_BMS_DEMAIS` (422),
`META_BM_NAO_ENCONTRADA` (404), `META_WABA_NAO_ENCONTRADA` (404),
`META_ATIVACAO_NAO_ENCONTRADA` (404), `META_BM_EXIGE_REAUTORIZACAO` (422),
`META_WABA_INDISPONIVEL` (422: restrita, banida ou com banimento agendado),
`META_BM_LIMITE_NUMEROS` (422), `META_NOME_EXIBICAO_INVALIDO` (400),
`META_BM_COM_ATIVACAO_EM_ANDAMENTO` (409), `META_PIN_INDISPONIVEL` (404),
`META_INDISPONIVEL` (503: erro transitório esgotado), `META_WEBHOOK_ASSINATURA_INVALIDA`
(401). O 503 corresponde ao `tipo` `INDISPONIVEL` da 001. Códigos gravados em `ativacoes_waba.erro_codigo` (sem HTTP):
`META_NUMERO_RECUSADO`, `META_NUMERO_JA_NO_WHATSAPP`, `META_CODIGO_RECUSADO`,
`META_REGISTRO_RECUSADO`, `META_PERMISSAO_AUSENTE`, `META_LIMITE_REGISTROS`,
`META_ATIVACAO_PEDIDO_SEM_CODIGO`, `META_ATIVACAO_PRAZO_ESGOTADO`. Exemplos de
mensagem: "A Meta não aceitou este número na sua WABA. Motivo informado pela Meta:
…"; "O código foi entregue, mas a Meta não confirmou o número. O valor do
pedido não é devolvido porque o código chegou. Veja o motivo e fale com o suporte se
precisar.".

**Modelo de dados** (`prisma/schema/meta.prisma`, nomes conforme a skill `database`; toda
tabela com `organizacao_id`, ids UUID v7, datas `timestamptz(3)`):

- `meta_bms`: `id`, `organizacao_id`, `meta_bm_id` (texto), `nome?`, `status`
  (`StatusBmMeta`: `CONECTADA`, `EXIGE_REAUTORIZACAO`), `token_cifrado` (formato de
  segredo cifrado da 001), `limite_mensagens?`, `max_numeros?` (int),
  `motivo_reautorizacao?`, `conectada_em`, `conectada_por_usuario_id`,
  `reautorizada_em?`, `ultima_sincronizacao_em?`, `sincronizacao_solicitada_em?`,
  `erro_sincronizacao?`, `criado_em`, `atualizado_em`. Único (`organizacao_id`,
  `meta_bm_id`).
- `meta_wabas`: `id`, `organizacao_id`, `bm_id` (FK, cascade), `meta_waba_id`, `nome?`,
  `saude?` (texto), `motivos_saude` (`jsonb`, padrão `[]`), `situacao_conta` (`SituacaoContaMeta`: `NORMAL`, `RESTRITA`,
  `BANIMENTO_AGENDADO`, `BANIDA`), `limite_mensagens?`, `ultimo_alerta_tipo?`,
  `ultimo_alerta_em?`, `webhooks_assinados_em?`, `sincronizada_em?`, `criado_em`,
  `atualizado_em`. Único (`organizacao_id`, `meta_waba_id`); índice (`meta_waba_id`) para
  o webhook.
- `meta_numeros`: `id`, `organizacao_id`, `waba_id` (FK, cascade), `meta_numero_id`,
  `waac_id?`, `numero_exibicao`, `nome_verificado?`, `status_nome?`, `nome_solicitado?`,
  `decisao_nome?`, `motivo_recusa_nome?`, `status_verificacao?`, `status?`, `qualidade?`,
  `plataforma?`, `vazao?`, `saude?`, `limite_mensagens?`, `sincronizado_em`. Único
  (`organizacao_id`, `meta_numero_id`).
- `ativacoes_waba`: `id`, `organizacao_id`, `pedido_id` (único), `waba_id?` (FK,
  `SET NULL`), `meta_waba_id`, `nome_exibicao`, `numero_telefone?`, `meta_numero_id?`,
  `etapa` (`EtapaAtivacaoWaba`), `status` (`StatusAtivacaoWaba`), `etapa_em_execucao`
  (bool), `pin_cifrado?`, `erro_codigo?`, `erro_mensagem?`, `erro_meta_codigo?` (int, só
  para suporte), `tentativas_etapa` (int), `numero_adicionado_em?`,
  `codigo_solicitado_em?`, `codigo_recebido_em?`, `codigo_confirmado_em?`,
  `registrado_em?`, `falhou_em?`, `criado_por_usuario_id`, `criado_em`, `atualizado_em`.
  Índices (`organizacao_id`, `status`, `criado_em`) e (`status`, `atualizado_em`) para a
  varredura.

**Filas (BullMQ):** `meta-sincronizacao` (`sincronizar-bm`, agendador
`meta-sincronizacao-periodica`), `meta-ativacao` (`avancar-ativacao`, agendador
`meta-ativacao-varredura`), `meta-webhooks` (`processar-webhook-meta`). Todas com
`removeOnComplete { age: 86400 }` e `removeOnFail { age: 604800 }`.

**Eventos e notificações:** SSE `pedido.atualizado` `{ id: pedidoId }` a cada mudança de
etapa e `meta.bm_sincronizada` `{ id: bmId }` no fim de cada sincronização; notificações (003) `meta.reautorizacao_necessaria` (Admins da organização),
`meta.ativacao_concluida` e `meta.ativacao_falhou` (criador do pedido e Admins).

**Auditoria (001):** `meta.bm_conectada`, `meta.bm_reautorizada`,
`meta.bm_desconectada`, `meta.ativacao_iniciada`, `meta.numero_registrado`,
`meta.pin_visualizado`, com usuário, organização, IP e ids (nunca token nem PIN).

**Variáveis de ambiente (esquema Zod da 001 e `.env.example`):** `META_APP_ID`,
`META_APP_SECRET`, `META_CONFIG_ID`, `META_GRAPH_VERSAO` (padrão `v27.0`),
`META_GRAPH_URL_BASE` (padrão `https://graph.facebook.com`; os testes apontam para o
servidor falso), `META_WEBHOOK_TOKEN_VERIFICACAO`, `META_HTTP_TEMPO_LIMITE_MS`, `META_SINCRONIZACAO_INTERVALO_MS`,
`META_SINCRONIZACAO_INTERVALO_MINIMO_MS`, `META_ATIVACAO_TENTATIVAS`, `LIMITE_META_POR_MINUTO`,
`META_ATIVACAO_VARREDURA_MS`, `META_ATIVACAO_PRAZO_MAXIMO_MS`. Regra Zod: as três
credenciais (`META_APP_ID`, `META_APP_SECRET`, `META_CONFIG_ID`) vêm todas ou nenhuma;
com credenciais, `META_WEBHOOK_TOKEN_VERIFICACAO` é obrigatória; configuração parcial
impede a subida. `META_CONFIG_ID` é o id da configuração "Geral" do Login do Facebook para
Empresas com token de acesso do usuário; `APP_URL` (001) forma a `redirect_uri`.

### Integrações externas

- **Meta Graph API v27.0** (guia `meta-whatsapp.md`) e **Login do Facebook para Empresas**.
  Permissões da configuração: `business_management` (listar as BMs marcadas),
  `whatsapp_business_management` (contas e números) e `whatsapp_business_messaging` para
  `register` (DP-12). Sem acesso avançado aprovado no App Review, a permissão só é pedida a
  quem tem função no app da Meta.
- **Ambientes:** local e testes sem credenciais (recurso desativado) ou com servidor HTTP
  falso (`node:http` no próprio teste, porta aleatória). Produção com o app da Cronn,
  configurado pelo Gabriel no painel da Meta (passos no guia).
- **Limites:** 200 chamadas/h por WABA (gestão); 10 registros por número em 72 h.

## Dependências

- **001 fundação:** config Zod, Pino com redação, `ErroDominio`/Problem Details, UUID v7,
  relógio, cifrador AES-256-GCM, Prisma multi-arquivo, Redis, BullMQ, guarda de `Origin`,
  limitador, hub SSE (`PublicadorTempoReal`), `PublicadorEventos` (`@OnEvent`),
  `RegistradorAuditoria`, OpenAPI.
- **002 identidade-acesso:** sessão, usuário atual, 2FA obrigatória para Admin.
- **003 organizacoes-equipe:** organização ativa, `@ExigePermissao`, `CriarNotificacao`.
- **006 pedidos:** ponto de extensão `ativacaoWaba`, eventos de pedido e caso de uso de
  consulta do pedido (estado, número, código recebido).
- Nenhuma dependência npm nova (HTTP com `fetch` nativo do Node 26; HMAC e números
  aleatórios com `node:crypto`).

## Decisões técnicas (ADRs)

### ADR-001 — Embedded Signup v4 com ids da sessão enviados pelo app (atende: RF03, RF05)
- **Substituída pela ADR-019** (15/12/2026).
- **Contexto:** o guia lista v4 e v5; na v5 a sessão troca `waba_id` por
  `messaging_account_ids` e a presença de `phone_number_id` não foi confirmada.
- **Decisão:** usar v4 (`META_EMBEDDED_SIGNUP_VERSAO=v4`, configurável). O app envia o
  `code` e os ids `business_id`, `waba_id` e `phone_number_id` do evento `FINISH`; a API
  confirma o acesso lendo a WABA com o token antes de gravar.
- **Motivo:** v4 é a versão padrão com o formato de sessão documentado. Descartado: v5
  (campos da sessão não confirmados) e confiar nos ids sem conferir (o app é não confiável).
- **Consequências:** migrar para v5 exige revisar o contrato da sessão; o campo é
  configurável e a API só depende do id da WABA.

### ADR-002 — Token por BM, substituído a cada novo login (atende: RF03a, RF05, RF06)
- **Contexto:** o token é do usuário que fez o login, vale cerca de 60 dias e não tem refresh
  token; um login pode liberar várias BMs. _(revista em 15/12/2026 pela ADR-019)_
- **Decisão:** um token cifrado por (`organizacao_id`, `meta_bm_id`), mesmo que o login tenha
  trazido várias BMs; cada login concluído substitui o token das BMs marcadas e é a forma de
  reautorizar.
- **Motivo:** a reautorização vira o mesmo fluxo da conexão, e desconectar uma BM apaga só o
  token dela. Descartado: token por WABA ou por usuário da Meta (tabela nova sem ganho).
- **Consequências:** ao vencer ou perder acesso, a próxima sincronização marca a BM para
  reautorização (RF11). BM que o mesmo usuário desmarcar num novo login também pode perder o
  acesso e cai nessa regra.

### ADR-003 — WABAs entram por sessão do Embedded Signup (atende: RF03, RF07)
- **Substituída pela ADR-020** (15/12/2026).
- **Contexto:** o guia não documenta a listagem de WABAs de uma BM.
- **Decisão:** cada sessão acrescenta a WABA escolhida; a sincronização atualiza só as
  WABAs já conhecidas.
- **Motivo:** não inventar endpoint (constituição, seção 3). Descartado: deduzir
  `owned_whatsapp_business_accounts` sem fonte.
- **Consequências:** para outra WABA da mesma BM, o Admin refaz o fluxo.

### ADR-004 — Ativação como máquina de estados em fila, ligada ao pedido por eventos e varredura (atende: RF15 a RF24)
- **Contexto:** a ativação depende do provedor e de quatro chamadas à Meta; o processo pode
  cair no meio (skill `meta-whatsapp`).
- **Decisão:** a linha da ativação nasce na transação do pedido; cada etapa roda num job
  idempotente com `jobId` por etapa; uma varredura a cada 60 s retoma ativações paradas.
- **Motivo:** nenhuma etapa se perde mesmo que um evento se perca depois do commit.
  Descartado: requisição síncrona (o código leva minutos) e um job único com as cinco
  etapas (repetiria chamadas já feitas).
- **Consequências:** a 006 chama um caso de uso da 007 na criação do pedido; acoplamento
  só pela porta.

### ADR-005 — Falha antes do código não cancela o pedido (atende: RF19)
- **Contexto:** se a Meta recusar o número antes de pedir o código, nenhum SMS chegará.
- **Decisão:** a ativação falha e o pedido segue o fluxo normal da 006: o número continua
  na tela para uso manual e, sem código na janela, a reserva é liberada (RF-PED-05).
- **Motivo:** nenhuma regra nova de dinheiro e nenhum acoplamento com o cancelamento.
  Descartado: cancelar o pedido automaticamente (exige respeitar tempo mínimo do
  provedor e tira do cliente a chance de usar o número).
- **Consequências:** a reserva fica presa até o fim da janela (20 min, DP-02).

### ADR-006 — PIN gerado, cifrado e gravado antes do registro (atende: RF17, RF22)
- **Contexto:** DP-04 define o PIN gerado pela plataforma e exibido ao Admin sob demanda.
- **Decisão:** 6 dígitos de `randomInt`, cifrados com AES-256-GCM, gravados antes do
  `register`; exibidos só pela rota de PIN, com auditoria; ausência do PIN responde
  `META_PIN_INDISPONIVEL`, sem erro interno.
- **Motivo:** a repetição do registro usa o mesmo PIN e o Admin consegue registrar de novo.
  Descartado: PIN escolhido pelo cliente (DP-04) e mostrar o PIN uma vez só.
- **Consequências:** o PIN é segredo de terceiro: nunca em log nem em resposta comum.

### ADR-007 — Webhook da Meta deduplicado por hash do corpo no Redis (atende: RF26)
- **Contexto:** a Meta não assina carimbo de tempo e reenvia por até 7 dias.
- **Decisão:** `SET NX` de `meta-webhook:<sha256>` com TTL de 7 dias, mais `jobId` igual;
  processamento idempotente (grava estado, não acumula).
- **Motivo:** cumpre o RNF-07 sem tabela nova. Descartado: tabela de webhooks recebidos
  (sem consulta que a justifique).
- **Consequências:** o Redis precisa de persistência (já exigida pela fila).

### ADR-008 — Adaptador HTTP com `fetch` nativo e servidor falso nos testes (atende: RF03 a RF21)
- **Contexto:** a constituição proíbe chamar a Meta real; o adaptador precisa de teste.
- **Decisão:** `MetaGraphAdaptador` usa `fetch` com `AbortSignal.timeout`; URL base em
  `META_GRAPH_URL_BASE`; os testes sobem um servidor `node:http` local que responde com os
  exemplos do guia e conferem método, caminho, corpo e `appsecret_proof`.
- **Motivo:** sem dependência nova; testa o adaptador real de ponta a ponta. Descartado:
  `nock`/MSW (dependência extra para o mesmo efeito) e SDK da Meta (não há SDK oficial
  para a Graph API em Node no guia).
- **Consequências:** a versão do Node precisa de `fetch` estável (Node 26, DP-18).

### ADR-009 — Jobs de sincronização e ativação sem retenção (atende: RF09, RF15 a RF24)
- **Contexto:** o `jobId` fixo deduplica, mas um job concluído e retido bloqueia o próximo com o mesmo id.
- **Decisão:** `sincronizar-bm-<bm>` e `ativacao-<id>-<etapa>[-tN]` com `removeOnComplete` e
  `removeOnFail` `true`; o id só deduplica enquanto o job está pendente ou ativo. O webhook
  (`meta-webhook-<sha>`) usa a retenção global.
- **Motivo:** uma nova sincronização pedida depois de uma concluída precisa entrar na fila.
  Descartado: id com horário (perde a deduplicação de pedidos seguidos).
- **Consequências:** histórico de jobs da Meta só no log.

### ADR-010 — A varredura respeita a espera das repetições (atende: RF18, RF24)
- **Contexto:** a varredura reenfileira ativações paradas; sem freio, adiantava a repetição
  agendada com espera exponencial.
- **Decisão:** `AtivacaoWaba.aguardandoRepeticao(agora)` devolve verdadeiro enquanto
  `atualizadoEm + esperaAntesDaTentativa(tentativas)` não passou (folga de 1 s); o avanço
  responde `AGUARDANDO` sem chamar a Meta.
- **Motivo:** a regra fica no domínio e vale para job e varredura. Descartado: checar só no
  agendador (a varredura não sabe da espera).
- **Consequências:** a ativação parada além da espera continua sendo retomada pela varredura.

### ADR-011 — Código aceito desde o início do `request_code` (atende: RF18, RF19)
- **Contexto:** o SMS pode chegar ao fornecedor antes de a resposta da Meta voltar.
- **Decisão:** `codigoSolicitado(agora, solicitadoEm)` grava o horário em que a chamada
  começou; o código recebido a partir dele vale.
- **Motivo:** não descartar o código certo por corrida de milissegundos. Descartado: aceitar
  qualquer código do pedido (um código antigo confirmaria o número errado).
- **Consequências:** `ChamadaPendente` leva `etapa` e `iniciadaEm`.

### ADR-012 — Conclusão só para a mesma etapa em execução (atende: RF15 a RF24)
- **Contexto:** um job velho pode terminar a chamada depois de outra etapa já ter avançado.
- **Decisão:** a conclusão só grava se a ativação está `EM_ANDAMENTO`, com `etapaEmExecucao`
  e na mesma etapa da chamada; senão responde `IGNORADA`.
- **Motivo:** evita voltar a etapa ou gravar resultado de outra chamada. Descartado: versão
  otimista na linha (mais uma coluna para o mesmo efeito, com o `FOR UPDATE` já existente).
- **Consequências:** nenhuma.

### ADR-013 — Dado de job inválido é `UnrecoverableError` (atende: RNF de filas)
- **Decisão:** os processadores validam o `data` com Zod e lançam `UnrecoverableError` se
  não bate; falhas vão ao log por `@OnWorkerEvent('failed')`.
- **Motivo:** repetir um job malformado só gasta tentativas. Descartado: aceitar e ignorar
  em silêncio.
- **Consequências:** job inválido fica em `failed` pela retenção global de 7 dias.

### ADR-014 — Envelope do webhook lido item a item, com tolerância (atende: RF26 a RF29)
- **Decisão:** cada `entry` e `change` é lido à parte; item ruim é pulado; campo opcional fora
  do formato vira nulo; campo obrigatório desconhecido vira `outro`. `waba_ban_state` aceita
  texto ou lista; `alert_type` direto ou em `alert_info`; teto por `_per_business` ou `_per_waba`.
- **Motivo:** a Meta muda campos sem aviso e um item ruim não pode derrubar o lote.
  Descartado: esquema estrito por corpo (um campo novo rejeitaria tudo).
- **Consequências:** campo novo da Meta é ignorado até ser mapeado.

### ADR-015 — Desconexão apaga na transação e cancela assinaturas depois do commit (atende: RF11)
- **Decisão:** o token é decifrado antes; BM, WABAs e números são apagados e a auditoria
  gravada na transação; o cancelamento da assinatura de webhooks roda em `aposConfirmar`,
  pulando a WABA que outra organização ainda tem; falha só vai ao log.
- **Motivo:** uma recusa da transação (ativação iniciada no meio) não deixa a BM conectada sem
  webhooks. Descartado: cancelar antes de apagar (ordem anterior).
- **Consequências:** a auditoria não registra quantas assinaturas foram canceladas.

### ADR-016 — Sincronização recusada para BM sem acesso (atende: RF09, RF12)
- **Decisão:** `SolicitarSincronizacaoBm` responde `META_BM_EXIGE_REAUTORIZACAO` quando a BM
  não está `CONECTADA`, sem enfileirar nem marcar pendência.
- **Motivo:** o processador ignora essa BM; a pendência ficaria marcada sem rodar.
- **Consequências:** o front mostra a reautorização em vez de "sincronizando".

### ADR-017 — Teto de números sem contar a ativação duas vezes (atende: RF15)
- **Decisão:** o teto soma os números da BM e as ativações `EM_ANDAMENTO` cujo número ainda não
  está em `meta_numeros` (`contarEmAndamentoForaDosNumerosNaBm`, SQL com `NOT EXISTS`).
- **Motivo:** depois da sincronização o número aparece nos dois lados e recusava ativação válida.
- **Consequências:** nenhuma.

### ADR-018 — Troca do adaptador da 006 e ligação entre módulos (atende: RF15, RF16)
- **Decisão:** `AtivacaoWabaDesativada` e `PEDIDO_ATIVACAO_WABA_INDISPONIVEL` saem; `pedidos`
  usa `AtivacaoWabaMetaAdaptador`, que chama `PrepararAtivacaoWabaCasoDeUso`; os módulos se
  importam por `forwardRef`; eventos de pedido entram como constantes locais. Integração
  desativada responde `META_INTEGRACAO_DESATIVADA`. Links das notificações: `/integracoes/bms`
  e `/pedidos/<id>`. Ban da WABA mapeado por `Map` (chave como `toString` não casa protótipo).
  Deduplicação do webhook apaga a chave no Redis (`esquecer`) se enfileirar falhar.
- **Motivo:** completa a ADR-007 da 006 sem `pedidos` importar o domínio de `meta`.
- **Consequências:** o teste de integração troca os provedores `OPCOES_META`, `META_GRAPH` e
  `ASSINATURA_WEBHOOK_META` em vez de usar variáveis de ambiente; escrito e não executado
  (Docker parado).

### ADR-019 — Login do Facebook para Empresas no lugar do Embedded Signup (atende: RF03, RF03a, RF04)
- **Contexto:** o Embedded Signup sempre pede um número de telefone e libera uma WABA por vez;
  o cliente quer só conectar as BMs que já tem.
- **Decisão:** configuração "Geral" com token de acesso do usuário, em página inteira: a API
  monta a URL e guarda o `state`; a Meta volta para `/integracoes/contas-meta`; o app envia
  `code` e `state` por `POST`.
- **Motivo:** é o fluxo manual documentado para token de usuário, dispensa número e SDK, e o
  `POST` mantém a permissão, a 2FA e a guarda de `Origin` já existentes. Descartado: Embedded
  Signup (exige número), `FB.login` (documentado com `config_id` só para token de usuário do
  sistema) e retorno direto na API (mais uma rota pública com cookie próprio).
- **Consequências:** o app precisa de acesso avançado a `business_management`; o token vence em
  cerca de 60 dias; `META_EMBEDDED_SIGNUP_VERSAO` sai e `META_CONFIG_ID` passa a ser o da
  configuração nova.

### ADR-020 — BMs e WABAs lidas da Meta a partir do que o token permite (atende: RF03a, RF03b, RF03c, RF04a, RF05)
- **Contexto:** o retorno do login traz só o `code`; as escolhas do Admin estão em
  `granular_scopes` do `debug_token`, que omite `target_ids` quando ele escolhe "todas".
- **Decisão:** BMs = alvos de `business_management` ou `/me/businesses`; WABAs = contas próprias
  e de clientes dessas BMs, filtradas pelos alvos de `whatsapp_business_management`. A escolha
  substitui a anterior na BM. Cada BM é gravada na sua transação, depois de todas as leituras.
- **Motivo:** o servidor não confia em id vindo do navegador; manter uma WABA desmarcada faria
  a sincronização falhar e derrubar a BM inteira. Descartado: transação única (passa do limite
  de 5 s do Prisma com muitas BMs).
- **Consequências:** WABA nova criada depois na Meta entra na sincronização (ADR-024); a assinatura de
  webhooks da WABA apagada não é cancelada (os avisos dela são ignorados).

### ADR-021 — Webhooks assinados na sincronização (atende: RF03a, RF07)
- **Contexto:** assinar no login faria uma chamada a mais por WABA dentro da requisição.
- **Decisão:** o login zera `webhooks_assinados_em`; a sincronização assina as WABAs sem essa
  data e tolera a recusa (tenta de novo na próxima).
- **Motivo:** resposta mais rápida e nova tentativa automática. Descartado: recusar a conexão
  quando a assinatura falha (o cliente veria erro por algo que não impede o uso).
- **Consequências:** os avisos da Meta começam alguns segundos depois da conexão.

### ADR-022 — Saúde `BLOCKED` informa, mas não impede a ativação (atende: RF07, RF15)
- **Contexto:** `health_status` diz se a conta consegue **enviar mensagens** e junta WABA, BM e
  app: um nó bloqueado deixa o total `BLOCKED`. Não é banimento. A documentação da Meta não diz
  que esse estado impede adicionar, confirmar ou registrar número; quem impede é a restrição da
  conta, que chega pelo webhook `account_update` (`situacaoConta`).
- **Decisão:** só `situacaoConta` diferente de `NORMAL` torna a WABA indisponível. Os `errors` da
  saúde são guardados em `motivos_saude` e devolvidos ao app.
- **Motivo:** a regra antiga escondia da compra contas em ordem. Descartado: liberar só para alguns
  códigos de erro (a Meta não publica a lista completa).
- **Consequências:** se a Meta recusar o número, a ativação falha depois da compra e o pedido segue
  (ADR-005); o app avisa antes. Comportamento com a Meta real não medido.

### ADR-023 — Número completo em `phone_number` e motivo da Meta na falha (atende: RF06, RF16, RF19, RF20)
- **Contexto:** em 15/12/2026 a Meta real recusou `POST /{waba}/phone_numbers` com HTTP 400 e código
  `100`, sem subcódigo, com o número enviado sem o `55`. A documentação diverge: a
  [referência do endpoint](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-account/phone-number-management-api)
  pede E.164 sem o `+` e usa esse mesmo erro como exemplo; o
  [guia de registro](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/registering-phone-numbers)
  aceita com ou sem o código do país; a referência da Graph API pede sem. A mensagem fixa mandava
  conferir o nome de exibição, sem a Meta ter dito isso.
- **Decisão:** enviar o número completo, junto com `cc`. Na falha permanente, acrescentar à mensagem
  o motivo da Meta (`error_user_msg`, senão `error_data.details`, senão `message`), com token,
  `appsecret_proof`, segredo do app, PIN e código trocados por `[oculto]`. O texto não vai ao log.
- **Motivo:** é o formato aceito por duas das três páginas, e o motivo permite corrigir sem comprar
  outro número às cegas.
- **Consequências:** o motivo pode vir em inglês. Não confirmado com a Meta real que o formato era a
  causa.

### ADR-024 — WABA nova da BM entra na sincronização (atende: RF07a)
- **Contexto:** o cliente conecta a BM, e não uma WABA. A WABA criada depois na Meta só entrava num
  novo login. A referência de
  [`owned_whatsapp_business_accounts`](https://developers.facebook.com/docs/marketing-api/reference/business/owned_whatsapp_business_accounts/)
  só permite leitura: não há criação de WABA por API documentada.
- **Decisão:** a sincronização lê as permissões do token e as WABAs da BM e grava as que faltam, só
  depois de conseguir ler os números delas e se o token da BM ainda for o mesmo. WABA que já está em
  outra BM da organização não muda de BM.
- **Motivo:** uma WABA que o token não lê faria a BM inteira exigir reautorização. Descartados: abrir
  o Embedded Signup para criar a WABA (termina sempre com um número verificado) e guardar as WABAs
  sem permissão (a Meta pode nem listá-las).
- **Consequências:** três chamadas a mais por BM em cada sincronização. Se o login deu acesso só a
  contas escolhidas, a nova não entra até o Admin conectar de novo e marcá-la. Não confirmado com a
  Meta real. WABA removida da BM na Meta continua sem tratamento.

### ADR-025 — Número registrado sincroniza a BM e avisa o app (atende: RF07b, RF17a)
- **Contexto:** em produção, o número ativado só apareceu na WABA depois de "Sincronizar". A ativação
  terminava sem atualizar os números, e a rotina roda a cada 6 h.
- **Decisão:** depois do commit do registro, enfileirar a sincronização da BM com `jobId` próprio da
  ativação; no fim de toda sincronização, publicar `meta.bm_sincronizada`.
- **Motivo:** reaproveita a leitura que já traz status, nome e saúde do número. Com o `jobId` da BM, o
  pedido seria descartado se outra sincronização estivesse em curso, e ela pode ter lido a WABA antes
  do registro. Descartado: gravar o número direto na ativação (faltariam os dados da Meta).
- **Consequências:** uma sincronização a mais por número ativado. Se a Meta demorar a refletir o
  registro, o status só muda na sincronização seguinte (não medido).

## Riscos e trade-offs

- `business_management` sem acesso avançado → clientes não conseguem conectar; Gabriel pede no
  App Review e testa antes com quem tem função no app.

- Registro exige `whatsapp_business_messaging` (DP-12) → erro traduzido
  `META_PERMISSAO_AUSENTE`; Gabriel confere no App Review antes de produção.
- Número reciclado já no WhatsApp → falha na etapa 1 ou 2 com mensagem simples; pedido
  segue normal (ADR-005).
- Troca de provedor deixa um número não verificado na WABA → aceito; exclusão de número
  fora do escopo.
- Teto de 2 números em BM não verificada nem sempre é conhecido → valida quando
  `max_numeros` veio pelo webhook; senão a Meta recusa e a mensagem explica.
- Campos `name` de BM/WABA não confirmados no guia → leitura tolerante, nulo aceito.
- Código da Meta vale cerca de 10 min; ativação parada por reautorização pode perder o
  código → RF24 encerra com mensagem.

## Critérios de aceitação

- [ ] (RF01, RF02) Sem `META_APP_ID`, `GET /v1/meta/configuracao` devolve
      `{ habilitado: false }` e `GET /v1/meta/bms` devolve 503
      `META_INTEGRACAO_DESATIVADA`; com só uma das três credenciais, a configuração da 001
      recusa a subida (teste do esquema).
- [ ] (RF03) `POST /v1/meta/conexoes/inicio` devolve a URL de `www.facebook.com` com os cinco
      parâmetros e nunca o segredo do app; duas chamadas geram `state` diferentes.
- [ ] (RF03a) Com o servidor falso, `POST /v1/meta/conexoes` troca o código com a mesma
      `redirect_uri`, confere e alonga o token, grava duas BMs marcadas e as WABAs, o token
      fica cifrado no banco (o texto do token não aparece na coluna), a auditoria
      `meta.bm_conectada` existe por BM e há um job de sincronização por BM.
- [ ] (RF03b) Sem `target_ids`, as BMs vêm de `/me/businesses` e nenhuma WABA é filtrada.
- [ ] (RF03c) WABA marcada de BM não marcada não é gravada e `contasIgnoradas` é 1; BM sem WABA
      é gravada com `wabas: []`.
- [ ] (RF04) `state` repetido, vencido, de outro usuário ou de outra organização → 422
      `META_CONEXAO_EXPIRADA` sem chamar a Meta; erro na troca → 422 `META_CODIGO_INVALIDO`;
      permissão ausente → 422 `META_PERMISSAO_NAO_CONCEDIDA`; nenhuma linha em `meta_bms`.
- [ ] (RF04a) Recusa em `owned_whatsapp_business_accounts` de uma BM grava as BMs, mantém as
      WABAs que ela tinha e devolve `contasLidas: false` nela.
- [ ] (RF05) Segundo login na mesma BM substitui o token, volta o status para `CONECTADA`,
      apaga a WABA desmarcada (menos a com ativação em andamento) e grava
      `meta.bm_reautorizada`.
- [ ] (RF06) Nenhuma resposta da API e nenhum log capturado no teste contém o token, o
      `appsecret_proof` ou o PIN.
- [ ] (RF07, RF09) `SincronizarBm` grava os campos do número a partir da resposta do
      servidor falso, apaga o número local ausente na resposta e assina os webhooks só da
      WABA que ainda não os tem; recusa na assinatura não derruba a BM.
- [ ] (RF07a) WABA nova e permitida pelo token entra na BM e sai sincronizada; a não permitida, a
      que está em outra BM e a que a Meta não deixa ler ficam como estão, e a BM segue `CONECTADA`.
- [ ] (RF07b) O fim da sincronização publica `meta.bm_sincronizada`, inclusive com erro da Meta; BM
      ignorada não publica.
- [ ] (RF08) Dois pedidos de sincronização seguidos geram um único job.
- [ ] (RF10) Operador lista BMs; Financeiro recebe 403; BM de outra organização responde 404.
- [ ] (RF11, RF12) Erro `190` numa chamada marca a BM como `EXIGE_REAUTORIZACAO`, cria
      notificação para os Admins e um pedido com `ativacaoWaba` nessa BM é recusado com
      `META_BM_EXIGE_REAUTORIZACAO` sem reservar saldo.
- [ ] (RF13, RF14) Desconexão apaga token, BM, WABAs e números, grava auditoria e chama
      `DELETE /{waba}/subscribed_apps`; com ativação em andamento, responde 409.
- [ ] (RF07, RF15) WABA com saúde `BLOCKED` e conta `NORMAL` fica disponível para ativação e traz
      os motivos da Meta.
- [ ] (RF15) Pedido com WABA de outra organização, WABA restrita ou nome com 2 caracteres
      é recusado com o código correspondente e nenhuma reserva é criada (integração com
      Testcontainers).
- [ ] (RF16, RF17) Com o provedor simulado e o servidor falso, a ativação passa por
      `NUMERO_ADICIONADO`, `CODIGO_SOLICITADO`, `CODIGO_RECEBIDO`, `CODIGO_CONFIRMADO` e
      `REGISTRADO`, com horário em cada etapa, `verify_code` recebe só dígitos e
      `register` recebe um PIN de 6 dígitos igual ao decifrado do banco.
- [ ] (RF17a) O registro enfileira uma sincronização da BM com `jobId` próprio; as etapas anteriores,
      não.
- [ ] (RF18) Novo `pedido.numero_obtido` com outro número em `CODIGO_SOLICITADO` refaz as
      etapas 1 e 2 com o número novo.
- [ ] (RF19) Erro permanente em `adicionarNumero` deixa a ativação `FALHOU` com mensagem
      simples, o motivo da Meta sem segredos, e o pedido continua `AGUARDANDO_CODIGO`.
- [ ] (RF20) Erro em `register` depois do código deixa a ativação `FALHOU` e nenhum
      lançamento de liberação ou estorno é criado para o pedido.
- [ ] (RF21) Erro `4` repetido gera no máximo `META_ATIVACAO_TENTATIVAS` chamadas na etapa;
      no registro, no máximo 3.
- [ ] (RF22) Admin obtém o PIN e a auditoria `meta.pin_visualizado` é gravada; Operador
      recebe 403; ativação sem PIN responde 404 `META_PIN_INDISPONIVEL`.
- [ ] (RF23) Cada mudança de etapa publica `pedido.atualizado` no hub SSE da organização.
- [ ] (RF24) `pedido.expirado` com ativação em `CODIGO_SOLICITADO` leva a `FALHOU` com
      `META_ATIVACAO_PEDIDO_SEM_CODIGO`.
- [ ] (RF25) `GET /v1/webhooks/meta` com token correto devolve o desafio; com token errado,
      403.
- [ ] (RF26, RF27) `POST` com assinatura válida enfileira um job; o mesmo corpo de novo não
      enfileira outro; assinatura inválida ou ausente responde 401 e nada é enfileirado.
- [ ] (RF28) Webhook `account_update` `DISABLED_UPDATE` marca a WABA como `BANIDA` nas duas
      organizações que a têm e novas ativações nela são recusadas com
      `META_WABA_INDISPONIVEL`.

## Plano de implementação

1. Variáveis `META_*` no esquema Zod da 001 e no `.env.example`, com a regra "todas ou
   nenhuma"; teste do esquema.
2. `prisma/schema/meta.prisma` (quatro tabelas e enums) e migração local.
3. Domínio: entidades, `NomeExibicao`, máquina de estados da `AtivacaoWaba`,
   `TradutorErroMeta`, `MetaErros`, com testes unitários (100%).
4. `MetaGraphPorta` e `MetaGraphAdaptador` com Zod nas respostas e `appsecret_proof`;
   testes com servidor `node:http` falso cobrindo cada operação e erros `190`, `4`,
   `136024`, `2388012`.
5. Repositórios Prisma e testes de integração (Testcontainers).
6. Casos de uso de configuração, conexão/reautorização e listagem; controlador e
   OpenAPI; testes.
7. Sincronização: caso de uso, fila, agendador, rota sob demanda; testes.
8. Desconexão; testes.
9. `PrepararAtivacaoWaba` ligado ao ponto de extensão da 006; `AvancarAtivacaoWaba`,
   assinatura dos eventos de pedido, fila `meta-ativacao`, varredura; testes unitários
   por etapa e falha por etapa; teste de integração do fluxo completo com o provedor
   simulado e o servidor falso.
10. Rota de PIN com auditoria; testes.
11. Webhook (verificação, assinatura, deduplicação, fila, processamento por `field`);
    testes.
12. Notificações, SSE e auditoria nos pontos definidos; `pnpm check` e
    `pnpm test:integration`.

## Skills relacionadas

- `.agents/skills/meta-whatsapp/` — regras da integração, etapas e anti-padrões.
- `.agents/skills/arquitetura/` — módulo, portas e adaptadores, eventos entre módulos.
- `.agents/skills/seguranca/` — tokens cifrados, webhook assinado, isolamento por organização.
- `.agents/skills/filas-tarefas/` — jobs idempotentes, `jobId`, agendadores, varredura.
- `.agents/skills/logs-erros/` — catálogo de erros e mensagens simples, redação de log.
- `.agents/skills/database/` — modelagem, índices e transações.
- `.agents/skills/carteira-financeiro/` — código entregue é venda concluída (RF20).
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
