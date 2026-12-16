# Spec 003 — Organizações, equipe, permissões e notificações no app

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`). Escrita sem rodada de perguntas, por ordem do Gabriel (02/12/2026):
> as lacunas foram decididas pela recomendação técnica e estão registradas como ADR.

| Campo | Valor |
|-------|-------|
| ID | 003 |
| Slug | `organizacoes-equipe` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-03 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Permitir que uma organização trabalhe em equipe com segurança: o Admin convida pessoas
por e-mail com um perfil, gerencia membros e edita os dados da organização; cada rota do
app passa a exigir uma permissão nomeada da matriz do PRD; quem é Admin ou tem perfil da
plataforma precisa de 2FA; o usuário troca a organização ativa; e o app recebe
notificações e eventos em tempo real da organização ativa (RF-ORG-01 a RF-ORG-06,
RF-AUT-09, RF-AUT-12, RF-NOT-01 convite, RF-NOT-02, RF-AUD-01 para permissões).

## Contexto

A spec 001 entrega a fundação (Problem Details, `GerenciadorTransacao`, `PublicadorEventos`,
hub de tempo real `PublicadorTempoReal`/`AssinanteTempoReal` no canal Redis
`eventos:organizacao:<id>`, `RegistradorAuditoria`, `@Idempotente()`,
`@LimitarRequisicoes('<politica>')`, `req.contexto`, filas BullMQ). A spec 002 entrega a
identidade (sessão no Redis, `SessaoGuarda` global com falha fechada, `@Publica()`,
`@ApenasSessao()`, `@ExigeContaVerificada()`, `@UsuarioAtual()`, `GET /v1/sessao`,
`EncerrarSessoesDoUsuarioCasoDeUso`, `DefinirOrganizacaoAtivaDaSessaoCasoDeUso`,
`BuscarUsuariosPorIdsCasoDeUso`, `CadastrarUsuarioCasoDeUso` com a opção interna
`emailJaConfirmado`), o **núcleo** de `organizacoes` (tabelas `organizacoes` e `membros`,
organização inicial criada quando a conta fica completa, RF-ORG-01) e a parte de e-mail
do módulo `notificacoes` (fila `notificacoes-email`, `EmailTransacionalPorta`).

Esta spec completa `organizacoes` e `notificacoes` e entrega três peças usadas por todas
as specs seguintes: o decorator `@ExigePermissao()` com o catálogo de permissões, o caso
de uso `CriarNotificacaoCasoDeUso` e a rota SSE `GET /v1/eventos`. As specs 004 a 010
protegem as rotas delas com as permissões daqui e publicam os próprios eventos SSE no
hub da 001. Os nomes da 001 e da 002 citados aqui seguem aquelas specs; se o código tiver
nome diferente, prevalece o código.

## Escopo

**Dentro do escopo**
- Catálogo de permissões nomeadas (matriz do PRD, DP-08), `@ExigePermissao()` e a guarda
  global `PermissaoGuarda` (organização ativa, membro ativo, organização não bloqueada,
  perfil com a permissão, 2FA quando exigida).
- Exigência de 2FA para permissões exclusivas do Admin e para todas as permissões da
  plataforma (RF-AUT-09, ADR-002).
- `organizacaoAtiva.permissoes`, `organizacaoAtiva.exigeSegundoFator` e
  `usuario.permissoesPlataforma` no contrato `SessaoAtual` da 002.
- Troca da organização ativa (`PUT /v1/sessao/organizacao-ativa`).
- Dados da organização: consultar e editar (RF-ORG-06).
- Membros: listar, alterar perfil, desativar, reativar e remover (RF-ORG-04), com a regra
  do último Admin (RF-ORG-05) e o encerramento das sessões (RF-AUT-12).
- Convites por e-mail: criar, listar, reenviar, cancelar, consultar pelo token, aceitar
  com conta existente e aceitar no cadastro (RF-ORG-03), com o e-mail `CONVITE`.
- Auditoria das ações de permissão e equipe (RF-AUD-01).
- Notificações no app: tabela, `CriarNotificacaoCasoDeUso` para os outros módulos,
  listagem, marcar como lida, limpeza periódica (RF-NOT-02).
- `GET /v1/eventos` (SSE da organização ativa) com batimento e revalidação da sessão.
- Evento SSE `organizacao.atualizada` e `notificacao.criada`.
- Extensão do seed local (convite pendente e notificações de exemplo).

**Fora do escopo**
- Cadastro, login, sessão, 2FA em si e organização inicial (spec 002).
- Bloqueio e desbloqueio de organizações e usuários pelo Super Admin e as rotas do painel
  (spec 010); aqui só a leitura do status `BLOQUEADA` na guarda.
- Escopos de chave de API e a guarda da API pública (spec 009): as rotas `/v1/publica`
  usam a guarda da 009, não `@ExigePermissao()`.
- Notificações específicas de cada módulo: cada spec dona chama
  `CriarNotificacaoCasoDeUso` com o próprio `tipo` (pedidos, carteira, Meta, landings,
  provedores).
- Eventos SSE de pedido e carteira (`pedido.atualizado`, `carteira.atualizada`): publicados
  pelas specs 006 e 004.
- Membro sair da organização por conta própria, transferência de propriedade e exclusão de
  organização (não pedidos no PRD).
- Notificações por push, WhatsApp ou SMS; preferências de notificação.
- Reenvio de eventos SSE perdidos (`Last-Event-ID`): o app recarrega o estado ao
  reconectar (ADR-008 da 001).

## Histórias de usuário

- **HU01** — Como Admin, quero convidar pessoas por e-mail com um perfil, para dividir o
  trabalho sem compartilhar a minha senha.
- **HU02** — Como pessoa convidada, quero aceitar o convite com a conta que já tenho ou
  criando uma conta, para entrar na organização.
- **HU03** — Como Admin, quero alterar o perfil, desativar, reativar e remover membros,
  para manter o acesso só de quem precisa.
- **HU04** — Como Admin, quero editar nome, documento, e-mail de contato e telefone da
  organização, para manter os dados corretos.
- **HU05** — Como usuário de várias organizações, quero trocar a organização ativa, para
  trabalhar em cada uma sem sair da conta.
- **HU06** — Como dono da plataforma, quero que cada ação do app só seja possível para o
  perfil certo e que Admins usem 2FA, para reduzir o estrago de uma conta roubada.
- **HU07** — Como usuário, quero ver notificações no app (código recebido, pedido
  expirado, recarga confirmada, BM exige reautorização, landing perto de vencer), para não
  perder nada importante.
- **HU08** — Como app do WabazSMS, quero receber eventos em tempo real da organização
  ativa, para atualizar pedidos, saldo e notificações sem recarregar a página.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin | Convida, gerencia membros e edita a organização (com 2FA). |
| Operador, Financeiro | Usam o app com as permissões do perfil; recebem notificações. |
| Pessoa convidada | Consulta e aceita o convite. |
| Super Admin, Suporte | Recebem as permissões da plataforma (rotas na spec 010). |
| Outros módulos | Usam `@ExigePermissao()`, `CriarNotificacaoCasoDeUso` e o hub SSE. |
| App (`wabazsms-app`) | Consome rotas, tela de convite, sino de notificações e SSE. |

## Requisitos Funcionais (EARS)

Permissões e 2FA

- **RF01** (HU06) — O sistema DEVE manter um catálogo de permissões nomeadas, cada uma com
  o escopo (`ORGANIZACAO` ou `PLATAFORMA`), os perfis que a possuem e se exige 2FA,
  conforme a tabela "Catálogo de permissões" (matriz do PRD, DP-08). _(ubíquo)_
- **RF02** (HU06) — QUANDO uma rota marcada com `@ExigePermissao(p)` de escopo
  `ORGANIZACAO` for chamada, o sistema DEVE exigir organização ativa na sessão, membro
  `ATIVO` nessa organização e perfil que possua `p`; SE faltar a organização ativa, ENTÃO
  DEVE responder 403 `ACESSO_SEM_ORGANIZACAO_ATIVA`; SE o membro não estiver ativo ou o
  perfil não tiver a permissão, ENTÃO DEVE responder 403 `ACESSO_NEGADO`. _(evento/indesejado)_
- **RF03** (HU06) — SE a organização ativa estiver `BLOQUEADA`, ENTÃO o sistema DEVE
  recusar toda rota de escopo `ORGANIZACAO` com 403 `ORGANIZACAO_BLOQUEADA`. _(indesejado)_
- **RF04** (HU06) — QUANDO uma rota marcada com permissão de escopo `PLATAFORMA` for
  chamada, o sistema DEVE exigir `perfilPlataforma` que possua a permissão, sem exigir
  organização ativa; senão, 403 `ACESSO_NEGADO`. _(evento)_
- **RF05** (HU06) — SE a permissão exigir 2FA e o usuário não tiver 2FA ativa ou a sessão
  não tiver passado pelo segundo fator, ENTÃO o sistema DEVE responder 403
  `ACESSO_SEGUNDO_FATOR_OBRIGATORIO`. [RF-AUT-09] (ADR-002) _(indesejado)_
- **RF06** (HU06) — O sistema DEVE incluir em `SessaoAtual` as permissões utilizáveis na
  organização ativa (`organizacaoAtiva.permissoes`), o indicador
  `organizacaoAtiva.exigeSegundoFator` e as permissões da plataforma
  (`usuario.permissoesPlataforma`). _(ubíquo)_

Organização ativa

- **RF07** (HU05) — QUANDO o usuário pedir a troca da organização ativa para uma
  organização em que é membro `ATIVO`, o sistema DEVE gravar a organização na sessão,
  atualizar `membros.ultimo_acesso_em` e devolver a `SessaoAtual`; SE não for membro ativo,
  ENTÃO DEVE responder 404 `ORGANIZACAO_NAO_ENCONTRADA`. [RF-ORG-02] _(evento/indesejado)_

Dados da organização

- **RF08** (HU04) — QUANDO o Admin editar nome, documento (CPF ou CNPJ válido), e-mail de
  contato ou telefone, o sistema DEVE gravar só os campos enviados, registrar a auditoria
  `organizacao.editada` com os nomes dos campos alterados e publicar
  `organizacao.atualizada`. [RF-ORG-06] _(evento)_

Membros

- **RF09** (HU03) — O sistema DEVE listar os membros da organização ativa com nome,
  e-mail, perfil, status, entrada e último acesso, paginados. _(ubíquo)_
- **RF10** (HU03) — QUANDO o Admin alterar o perfil de um membro, o sistema DEVE gravar o
  novo perfil e registrar `membro.perfil_alterado` com perfil anterior e novo. [RF-ORG-04]
  _(evento)_
- **RF11** (HU03) — QUANDO o Admin desativar um membro, o sistema DEVE marcá-lo como
  `DESATIVADO`, encerrar todas as sessões desse usuário e registrar `membro.desativado`.
  [RF-ORG-04, RF-AUT-12] (ADR-004) _(evento)_
- **RF12** (HU03) — QUANDO o Admin reativar um membro desativado, o sistema DEVE marcá-lo
  como `ATIVO` e registrar `membro.reativado`. [RF-ORG-04] _(evento)_
- **RF13** (HU03) — QUANDO o Admin remover um membro, o sistema DEVE apagar o vínculo,
  encerrar todas as sessões desse usuário e registrar `membro.removido` com o perfil que o
  membro tinha. [RF-ORG-04, RF-AUT-12] (ADR-004, ADR-005) _(evento)_
- **RF14** (HU03) — SE alterar perfil, desativar ou remover deixar a organização sem
  nenhum membro `ADMIN` `ATIVO` com usuário `ATIVO`, ENTÃO o sistema DEVE recusar com 422
  `ORGANIZACAO_SEM_ADMIN_ATIVO`, inclusive quando o Admin age sobre si mesmo. [RF-ORG-05]
  (ADR-006) _(indesejado)_
- **RF15** (HU03) — QUANDO um membro tiver perfil ou status alterado, o sistema DEVE
  publicar `organizacao.atualizada` no hub, para o app recarregar a sessão. _(evento)_

Convites

- **RF16** (HU01) — QUANDO o Admin convidar um e-mail com um perfil, o sistema DEVE criar
  o convite `PENDENTE` com validade de 7 dias (DP-22), guardar só o hash do token, enviar o
  e-mail `CONVITE` com o link `APP_URL/convites/aceitar?token=<token>` e registrar
  `convite.criado`. [RF-ORG-03, RF-NOT-01] _(evento)_
- **RF17** (HU01) — SE o e-mail já for de um membro da organização (qualquer status),
  ENTÃO o sistema DEVE recusar com 409 `ORGANIZACAO_CONVITE_JA_MEMBRO`; SE já houver convite
  pendente e não vencido para o e-mail, ENTÃO DEVE recusar com 409
  `ORGANIZACAO_CONVITE_PENDENTE_EXISTENTE`; SE a organização já tiver 50 convites pendentes,
  ENTÃO DEVE recusar com 422 `ORGANIZACAO_LIMITE_CONVITES`. _(indesejado)_
- **RF18** (HU01) — QUANDO o Admin reenviar um convite pendente, o sistema DEVE gerar
  token novo (o anterior deixa de valer), renovar a validade para 7 dias, reenviar o e-mail
  e registrar `convite.reenviado`; SE o último envio tiver menos de 60 s, ENTÃO DEVE
  responder 429 `ORGANIZACAO_CONVITE_REENVIO_MUITO_CEDO`. [RF-ORG-03] _(evento/indesejado)_
- **RF19** (HU01) — QUANDO o Admin cancelar um convite pendente, o sistema DEVE marcá-lo
  como `CANCELADO` e registrar `convite.cancelado`; SE o convite não estiver pendente,
  ENTÃO DEVE responder 409 `ORGANIZACAO_CONVITE_NAO_PENDENTE`. [RF-ORG-03]
  _(evento/indesejado)_
- **RF20** (HU01) — O sistema DEVE listar os convites da organização ativa com e-mail,
  perfil, situação (`PENDENTE`, `EXPIRADO`, `ACEITO`, `CANCELADO`), quem convidou,
  validade e último envio. _(ubíquo)_
- **RF21** (HU02) — QUANDO alguém consultar um token de convite válido, o sistema DEVE
  devolver nome da organização, perfil, e-mail convidado, validade e se já existe conta com
  esse e-mail; SE o token for desconhecido, vencido, aceito ou cancelado, ENTÃO DEVE
  responder 400 `ORGANIZACAO_CONVITE_INVALIDO`, sem dizer qual o motivo. _(evento/indesejado)_
- **RF22** (HU02) — QUANDO um usuário autenticado aceitar um convite válido cujo e-mail é
  igual ao da conta, o sistema DEVE criar o membro `ATIVO` com o perfil do convite, marcar o
  convite como `ACEITO`, tornar essa organização a ativa da sessão, registrar
  `convite.aceito` e devolver a `SessaoAtual`; SE o e-mail for diferente, ENTÃO DEVE
  responder 403 `ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE`. _(evento/indesejado)_
- **RF23** (HU02) — QUANDO um visitante se cadastrar pela rota de cadastro da 002 com
  `tokenConvite` válido e o mesmo e-mail do convite, o sistema DEVE criar a conta com
  e-mail já confirmado, criar a organização inicial dele (RF-ORG-01), criar o membro na
  organização do convite, marcar o convite como `ACEITO` e abrir a sessão com a
  organização do convite ativa; SE o e-mail divergir, ENTÃO DEVE responder 403
  `ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE` sem criar a conta. (ADR-003) _(evento/indesejado)_

Notificações no app

- **RF24** (HU07) — QUANDO um módulo chamar `CriarNotificacaoCasoDeUso` com destinatários
  (lista de usuários, permissão na organização ou perfil da plataforma), o sistema DEVE
  gravar uma notificação por usuário destinatário ativo, ignorar duplicata pela chave de
  deduplicação e, depois do commit, publicar `notificacao.criada` no canal da organização.
  [RF-NOT-02] _(evento)_
- **RF25** (HU07) — O sistema DEVE listar as notificações do usuário na organização ativa e
  as da plataforma (sem organização), da mais nova para a mais antiga, paginadas, com o
  total de não lidas, e com filtro `apenasNaoLidas`. _(ubíquo)_
- **RF26** (HU07) — QUANDO o usuário marcar uma notificação dele como lida, ou todas, o
  sistema DEVE gravar `lida_em`; SE a notificação não for do usuário, ENTÃO DEVE responder
  404 `NOTIFICACAO_NAO_ENCONTRADA`. _(evento/indesejado)_
- **RF27** (HU07) — O sistema DEVE apagar notificações com mais de
  `NOTIFICACOES_RETENCAO_DIAS` (padrão 90) dias, uma vez por dia. _(ubíquo)_
- **RF28** (HU07) — O sistema NÃO DEVE gravar em título ou mensagem de notificação código
  recebido, PIN, token, segredo ou documento completo. _(ubíquo)_

Eventos em tempo real

- **RF29** (HU08) — QUANDO o usuário abrir `GET /v1/eventos`, o sistema DEVE manter um
  fluxo SSE com os eventos do canal da organização ativa e enviar o evento `ping` a cada
  `SSE_HEARTBEAT_SEGUNDOS` (padrão 25). _(evento)_
- **RF30** (HU08) — ONDE o evento tiver `dados.usuarioId`, o sistema DEVE entregá-lo só à
  conexão desse usuário. _(opcional)_
- **RF31** (HU08) — SE, a cada batimento, a sessão tiver acabado, o membro não estiver
  mais ativo ou a organização ativa da sessão tiver mudado, ENTÃO o sistema DEVE enviar o
  evento `sessao.encerrada` e fechar o fluxo. _(indesejado)_

## Requisitos Não-Funcionais

- **RNF01** — A `PermissaoGuarda` faz no máximo 1 consulta ao banco por requisição
  (membro + organização num `SELECT` com junção) e acrescenta P95 ≤ 5 ms com o banco local
  (medido no teste de integração com 200 requisições).
- **RNF02** — Do `publicar` no hub até o evento chegar ao cliente SSE: P95 ≤ 1 s no
  ambiente local (teste de integração com 50 eventos). RNF-02 do produto (código em tempo
  real) depende disso.
- **RNF03** — Uma instância sustenta 500 conexões SSE simultâneas com uma única conexão
  assinante no Redis por processo (ADR-008 da 001); conferido em teste de integração com
  500 assinantes simulados em memória.
- **RNF04** — Token de convite com 256 bits de entropia (`randomBytes(32)` base64url),
  guardado só como SHA-256; comparação por busca do hash.
- **RNF05** — Rotas públicas de convite (`consultar`) e o cadastro com convite usam a
  política `autenticacao` da 001 (10/min por IP, DP-22).
- **RNF06** — `GET /v1/notificacoes` responde em P95 ≤ 100 ms com 10 000 notificações do
  usuário (índice `(usuario_id, organizacao_id, criado_em)`).
- **RNF07** — Cobertura ≥ 80%; 100% nas regras de domínio do catálogo de permissões e da
  regra do último Admin.

## Design técnico

### Módulos e camadas

- `src/modulos/organizacoes/` (completa o núcleo da 002):
  - `dominio/`: `Organizacao` (editar dados), `Membro` (alterar perfil, desativar,
    reativar), `Convite` (situação calculada, aceitar, cancelar, reenviar),
    `CatalogoPermissoes` (permissões, perfis, 2FA), `PoliticaUltimoAdmin` (serviço de
    domínio puro), `Telefone` (valor), erros `ORGANIZACAO_*`, `ACESSO_*`.
  - `aplicacao/casos-de-uso/`: `TrocarOrganizacaoAtivaCasoDeUso`,
    `ObterOrganizacaoCasoDeUso`, `EditarOrganizacaoCasoDeUso`, `ListarMembrosCasoDeUso`,
    `AlterarPerfilMembroCasoDeUso`, `DesativarMembroCasoDeUso`, `ReativarMembroCasoDeUso`,
    `RemoverMembroCasoDeUso`, `CriarConviteCasoDeUso`, `ListarConvitesCasoDeUso`,
    `ReenviarConviteCasoDeUso`, `CancelarConviteCasoDeUso`, `ConsultarConviteCasoDeUso`,
    `AceitarConviteCasoDeUso`, `AceitarConviteNoCadastroCasoDeUso` (exportado, usado pela
    002), `AvaliarPermissaoCasoDeUso` (usado pela guarda), `ObterAcessoDoUsuarioCasoDeUso`
    (exportado: permissões para a `SessaoAtual`), `ConsultarSituacaoOrganizacaoCasoDeUso`
    (exportado: status da organização, usado por 008, 009 e 010),
    `ConsultarMembroCasoDeUso` (exportado: perfil e status de um usuário numa organização,
    usado pela 009), `ListarUsuariosComPermissaoCasoDeUso` (exportado; usado pelas
    notificações).
  - `aplicacao/portas/`: `OrganizacaoRepositorio`, `MembroRepositorio`,
    `ConviteRepositorio`, `SessoesPorta` (encerrar sessões e definir organização ativa,
    implementada com os casos de uso da 002), `UsuariosPorta` (buscar por ids e por
    e-mail, 002), `EmailTransacionalPorta` (da 002), `GeradorTokenPorta`.
  - `infraestrutura/`: repositórios Prisma, TypedSQL `bloquear-organizacao.sql`
    (`SELECT ... FOR UPDATE`), adaptadores das portas da 002.
  - `apresentacao/`: `ExigePermissao` (decorator), `PermissaoGuarda` (`APP_GUARD`
    registrada depois da `SessaoGuarda`), `SessaoOrganizacaoControlador`,
    `OrganizacaoControlador`, `MembrosControlador`, `ConvitesControlador`.
- `src/modulos/notificacoes/` (completa a parte de e-mail da 002):
  - `dominio/`: `Notificacao`, `DestinatariosNotificacao` (união: usuários, permissão,
    perfil da plataforma), erros `NOTIFICACAO_*`.
  - `aplicacao/casos-de-uso/`: `CriarNotificacaoCasoDeUso` (exportado),
    `ListarNotificacoesCasoDeUso`, `MarcarNotificacaoLidaCasoDeUso`,
    `MarcarTodasNotificacoesLidasCasoDeUso`, `LimparNotificacoesAntigasCasoDeUso`,
    `AbrirFluxoEventosCasoDeUso` (assina o hub e revalida a sessão).
  - `aplicacao/portas/`: `NotificacaoRepositorio`, `DestinatariosPorta` (resolve
    permissão → usuários pelo módulo `organizacoes`; perfil da plataforma → usuários pelo
    módulo `identidade`), `ValidadorSessaoPorta` (sessão ainda vigente e organização
    ativa, 002).
  - `infraestrutura/`: repositório Prisma, processador da fila `notificacoes-manutencao`.
  - `apresentacao/`: `NotificacoesControlador`, `EventosControlador` (`@Sse`).
- Mudanças pontuais na 002 (feitas por esta spec):
  - `Documento` (CPF/CNPJ) sai de `identidade/dominio` para `compartilhado/dominio`, porque
    `organizacoes` também valida documento (fronteira de camadas da 001, ADR-001.19).
  - `POST /v1/autenticacao/cadastro` aceita `tokenConvite` opcional (RF23), usando a
    porta `ConvitesPorta` declarada em `identidade/aplicacao/portas/` e implementada com
    `AceitarConviteNoCadastroCasoDeUso`.
  - `ObterSessaoAtualCasoDeUso` usa `ObterAcessoDoUsuarioCasoDeUso` para preencher as
    permissões (RF06).
  - Rotas da 002 que hoje usam `@ApenasSessao()` continuam assim (são da conta, não da
    organização).

### Catálogo de permissões

Fonte única em `organizacoes/dominio/catalogo-permissoes.ts`. Perfis da organização:
`ADMIN` (A), `OPERADOR` (O), `FINANCEIRO` (F). Perfis da plataforma: `SUPER_ADMIN` (SA),
`SUPORTE` (SU). "2FA" = exige 2FA ativa e sessão verificada (RF05).

| Permissão | Escopo | Perfis | 2FA | Uso (spec) |
|---|---|---|---|---|
| `organizacao:ler` | ORGANIZACAO | A, O, F | não | dados da organização, `GET /v1/eventos` (003) |
| `organizacao:editar` | ORGANIZACAO | A | sim | editar organização (003) |
| `equipe:gerenciar` | ORGANIZACAO | A | sim | membros e convites (003) |
| `pedidos:criar` | ORGANIZACAO | A, O | não | criar, cancelar, novo SMS (006) |
| `pedidos:ler` | ORGANIZACAO | A, O, F | não | listar e ver pedidos, preços (006) |
| `carteira:ler-saldo` | ORGANIZACAO | A, O, F | não | saldo (004) |
| `carteira:recarregar` | ORGANIZACAO | A, F | não | criar recarga Pix, aceitar termos (004) |
| `carteira:ler-extrato` | ORGANIZACAO | A, F | não | extrato, CSV, recargas (004) |
| `landings:gerenciar` | ORGANIZACAO | A, O | não | landings (008) |
| `meta:ler` | ORGANIZACAO | A, O | não | ver BMs/WABAs, escolher WABA no pedido (007) |
| `meta:gerenciar` | ORGANIZACAO | A | sim | conectar/desconectar BM, ver PIN (007) |
| `integracoes:gerenciar` | ORGANIZACAO | A | sim | chaves de API e webhooks (009) |
| `plataforma:ler` | PLATAFORMA | SA, SU | sim | consultas do painel (010) |
| `plataforma:configurar` | PLATAFORMA | SA | sim | provedores, preços, cotação (005, 006, 010) |
| `plataforma:financeiro` | PLATAFORMA | SA | sim | ajuste manual e estorno (004, 006, 010) |
| `plataforma:moderar` | PLATAFORMA | SA | sim | bloquear/desbloquear (010) |

Notas: "Comprar número e ativar na WABA" do PRD = `pedidos:criar` + `meta:ler`. "Recarregar
e ver extrato" = `carteira:recarregar` + `carteira:ler-extrato`. As specs 007, 008 e 009
propuseram nomes com ponto (`meta.ler`, `landings.gerenciar`, `integracoes.gerenciar`) e
disseram para usar os da 003: os nomes válidos são os desta tabela (com dois-pontos).
Acrescentar permissão é mudar só este catálogo e a tabela; o teste de contrato do RF01
compara os dois.

`@ExigePermissao(...permissoes)` exige **todas** as permissões listadas; todas precisam
ter o mesmo escopo (verificado na subida, falha alta). A guarda também conta como "rota
com política de acesso" para a regra de falha fechada da 002.

### Fluxos principais

1. **PermissaoGuarda** (global, depois da `SessaoGuarda`): sem `@ExigePermissao` → passa
   (a `SessaoGuarda` já aplicou `@Publica`/`@ApenasSessao`). Com permissão de escopo
   `ORGANIZACAO`: lê `organizacaoId` do `req.contexto` → sem ele, 403
   `ACESSO_SEM_ORGANIZACAO_ATIVA` → um `SELECT` de `membros` com junção em `organizacoes`
   → membro ausente ou `DESATIVADO`, 403 `ACESSO_NEGADO` → organização `BLOQUEADA`, 403
   `ORGANIZACAO_BLOQUEADA` → perfil sem a permissão, 403 `ACESSO_NEGADO` → permissão com
   2FA sem `doisFatoresAtivo && segundoFatorVerificado`, 403
   `ACESSO_SEGUNDO_FATOR_OBRIGATORIO`. Grava `perfilOrganizacao` no `req.contexto`. Com
   permissão de escopo `PLATAFORMA`: confere `perfilPlataforma` e 2FA. Toda recusa gera
   log `warn` com rota, permissão e motivo (sem dados pessoais).
2. **Troca de organização ativa** (`PUT /v1/sessao/organizacao-ativa`, `@ApenasSessao`):
   valida membro `ATIVO` → `DefinirOrganizacaoAtivaDaSessaoCasoDeUso` (002) → atualiza
   `ultimo_acesso_em` → devolve `SessaoAtual`. O app reabre o SSE depois da troca (o fluxo
   antigo fecha no próximo batimento, RF31).
3. **Alterar perfil / desativar / remover**: transação → bloqueia a linha da organização
   (`SELECT ... FOR UPDATE` por TypedSQL) → carrega membros `ADMIN` ativos →
   `PoliticaUltimoAdmin.verificar(alvo, acao)` → grava → auditoria (mesma transação) →
   commit → `aposConfirmar`: encerra sessões do usuário alvo (desativar e remover) e
   publica `organizacao.atualizada`. O bloqueio na organização serializa ações
   concorrentes de dois Admins que se rebaixam ao mesmo tempo.
4. **Criar convite**: transação → bloqueia a organização → confere membro existente pelo
   e-mail (via `UsuariosPorta.buscarPorEmail` + `membros`) → convite pendente vencido do
   mesmo e-mail vira `CANCELADO` → confere pendente vigente e o limite de 50 → gera token,
   grava hash → auditoria → commit → enfileira e-mail `CONVITE` (link no
   `parametrosSensiveis`, cifrado, como na 002) com `jobId`
   `email-CONVITE-<conviteId>-<envios>`.
5. **Aceitar com conta** (`POST /v1/convites/aceitar`, `@ApenasSessao`): busca o convite
   pelo hash com `FOR UPDATE` → `Convite.aceitar(agora)` (vigente e pendente) → e-mail da
   conta igual ao do convite → sem membro existente (senão 409
   `ORGANIZACAO_CONVITE_JA_MEMBRO`) → cria membro → auditoria (ator = usuário que aceita)
   → commit → define a organização ativa da sessão → `SessaoAtual`.
6. **Aceitar no cadastro** (RF23): o caso de uso de cadastro da 002, quando recebe
   `tokenConvite`, chama `ConvitesPorta.validarParaCadastro(token, email)` antes de tudo
   (erro → nada é criado), cria o usuário com `emailJaConfirmado` e, na mesma transação,
   `AceitarConviteNoCadastroCasoDeUso` (membro + convite `ACEITO` + auditoria); a
   organização inicial nasce pela regra da 002 (conta completa); a sessão abre com a
   organização do convite ativa.
7. **Notificação**: `CriarNotificacaoCasoDeUso.executar(entrada)` → resolve destinatários
   (`usuarioIds` filtrados por membro ativo quando há organização; `permissao` → membros
   `ATIVO` cujo perfil tem a permissão; `perfilPlataforma` → usuários com o perfil) →
   `INSERT ... ON CONFLICT (usuario_id, chave_deduplicacao) DO NOTHING` usando a transação
   corrente, se houver → `aposConfirmar`: publica `notificacao.criada` `{ id, usuarioId }`
   por notificação no canal da organização (sem organização: não publica, ADR-007).
   Os módulos chamam o caso de uso dentro da própria transação ou num ouvinte de evento
   de domínio; quando o efeito não pode se perder, dentro de um job BullMQ.
8. **SSE** (`GET /v1/eventos`, `@ExigePermissao('organizacao:ler')`): `AbrirFluxoEventosCasoDeUso`
   devolve um `Observable` que junta `AssinanteTempoReal.assinar(organizacaoId)` (filtrado
   pelo RF30) e um intervalo de `SSE_HEARTBEAT_SEGUNDOS` que revalida sessão, membro e
   organização ativa (RF31) e emite `ping`. Fechamento do cliente cancela a assinatura
   (sem vazamento de assinantes, conferido em teste).

### Contratos (API / dados)

Rotas sob `/v1`, Problem Details, camelCase, datas ISO 8601 UTC, ids UUID v7, paginação
`pagina` (padrão 1) e `tamanho` (padrão 20, máximo 100) com resposta
`{ itens, total, pagina, tamanho }`.

| Método e rota | Acesso | Corpo / query | Resposta |
|---|---|---|---|
| `PUT /v1/sessao/organizacao-ativa` | `@ApenasSessao` | `{ organizacaoId }` | `200 SessaoAtual` |
| `GET /v1/organizacao` | `organizacao:ler` | — | `200 Organizacao` |
| `PATCH /v1/organizacao` | `organizacao:editar` | `{ nome?, documento?, emailContato?, telefone? }` (ao menos 1) | `200 Organizacao` |
| `GET /v1/membros` | `equipe:gerenciar` | `pagina`, `tamanho`, `status?`, `perfil?` | `200 { itens: Membro[], ... }` |
| `PATCH /v1/membros/{id}` | `equipe:gerenciar` | `{ perfil }` | `200 Membro` |
| `POST /v1/membros/{id}/desativar` | `equipe:gerenciar` | — | `200 Membro` |
| `POST /v1/membros/{id}/reativar` | `equipe:gerenciar` | — | `200 Membro` |
| `DELETE /v1/membros/{id}` | `equipe:gerenciar` | — | `204` |
| `GET /v1/convites` | `equipe:gerenciar` | `pagina`, `tamanho`, `situacao?` | `200 { itens: Convite[], ... }` |
| `POST /v1/convites` | `equipe:gerenciar` | `{ email, perfil }` | `201 Convite` |
| `POST /v1/convites/{id}/reenviar` | `equipe:gerenciar` | — | `200 Convite` |
| `POST /v1/convites/{id}/cancelar` | `equipe:gerenciar` | — | `200 Convite` |
| `POST /v1/convites/consultar` | `@Publica`, limite `autenticacao` | `{ token }` | `200 ConviteConsulta` |
| `POST /v1/convites/aceitar` | `@ApenasSessao` | `{ token }` | `200 SessaoAtual` |
| `POST /v1/autenticacao/cadastro` (002) | `@Publica` | corpo da 002 + `tokenConvite?` | `201 SessaoAtual` |
| `GET /v1/notificacoes` | `@ApenasSessao` | `pagina`, `tamanho`, `apenasNaoLidas?` | `200 { itens: Notificacao[], total, pagina, tamanho, totalNaoLidas }` |
| `POST /v1/notificacoes/{id}/lida` | `@ApenasSessao` | — | `204` |
| `POST /v1/notificacoes/marcar-todas-lidas` | `@ApenasSessao` | — | `204` |
| `GET /v1/eventos` | `organizacao:ler` | — | `200 text/event-stream` |

`{id}` de membro é o `id` da linha de `membros` (não o do usuário). O token vai no corpo,
nunca na URL da API (a URL do app leva o token só até a tela, que o envia no corpo).

`Organizacao`:

```json
{
  "id": "0193a3f2-8000-7000-8000-000000000001",
  "nome": "Loja Exemplo",
  "documento": { "tipo": "CNPJ", "numero": "11444777000161" },
  "emailContato": "contato@exemplo.com.br",
  "telefone": "+5511988887777",
  "status": "ATIVA",
  "criadoEm": "2026-12-03T12:00:00.000Z"
}
```

`Membro`: `{ id, usuarioId, nome, email, perfil, status, ultimoAcessoEm, criadoEm, voce }`
(`voce` = é o usuário da sessão).

`Convite`: `{ id, email, perfil, situacao, convidadoPor: { usuarioId, nome }, expiraEm,
ultimoEnvioEm, envios, aceitoEm, criadoEm }`.

`ConviteConsulta`: `{ organizacaoNome, perfil, email, expiraEm, contaExistente }`.

`Notificacao`:

```json
{
  "id": "0193a3f2-a000-7000-8000-000000000003",
  "tipo": "pedido.codigo_recebido",
  "titulo": "Código recebido",
  "mensagem": "O código do número +55 11 98842-7310 chegou.",
  "link": "/pedidos/0193a3f2-b000-7000-8000-000000000004",
  "organizacaoId": "0193a3f2-8000-7000-8000-000000000001",
  "lida": false,
  "lidaEm": null,
  "criadoEm": "2026-12-03T12:01:30.000Z"
}
```

Extensão da `SessaoAtual` (compatível com a 002):

```json
{
  "usuario": { "...": "campos da 002", "permissoesPlataforma": [] },
  "organizacaoAtiva": {
    "id": "0193a3f2-8000-7000-8000-000000000001",
    "nome": "Loja Exemplo",
    "perfil": "ADMIN",
    "permissoes": ["organizacao:ler", "pedidos:criar", "pedidos:ler", "carteira:ler-saldo",
                   "carteira:recarregar", "carteira:ler-extrato", "landings:gerenciar", "meta:ler"],
    "exigeSegundoFator": true
  }
}
```

`permissoes` lista só as utilizáveis agora; com `exigeSegundoFator: true` o app mostra o
aviso "Ative a verificação em duas etapas para gerenciar equipe, Meta e integrações".

Validação (Zod, `z.strictObject`): `email` `z.email()` até 254, normalizado para
minúsculas; `perfil` `ADMIN | OPERADOR | FINANCEIRO`; `nome` 2 a 120; `documento` como na
002; `emailContato` `z.email()`; `telefone` E.164 brasileiro (`^\+55\d{10,11}$`), ou
`null` para apagar; `token` 43 caracteres base64url; `apenasNaoLidas` booleano em texto.

**SSE (`GET /v1/eventos`)** — cabeçalhos `Content-Type: text/event-stream`,
`Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`. Cada mensagem:
`id: <eventoId>`, `event: <tipo>`, `data: <JSON de dados>`. Catálogo de eventos (todas as
specs; a mensagem do hub segue `{ id, tipo, dados }` da 001):

| `event` | `dados` | Publicado por |
|---|---|---|
| `ping` | `{}` | 003 (batimento) |
| `sessao.encerrada` | `{ motivo: "SESSAO" \| "MEMBRO" \| "ORGANIZACAO_TROCADA" }` | 003 (antes de fechar) |
| `organizacao.atualizada` | `{ id }` | 003 |
| `notificacao.criada` | `{ id, usuarioId }` | 003 (filtrado por usuário) |
| `carteira.atualizada` | `{ saldoDisponivelCentavos, saldoReservadoCentavos }` | 004 |
| `pedido.atualizado` | `{ id }` | 006 (e 007 nas etapas de ativação) |
| `meta.bm_sincronizada` | `{ id }` | 007 (fim da sincronização da BM) |

O app trata todo evento como "recarregue o recurso" (os dados são mínimos de propósito).

**E-mail `CONVITE`** (acrescentado aos modelos da 002): assunto "Você foi convidado para
<organização> no WabazSMS"; corpo com nome de quem convidou, organização, perfil em
português, validade e o botão para o link `APP_URL/convites/aceitar?token=<token>`.

**Catálogo de erros**

| `codigo` | HTTP | Quando |
|---|---|---|
| `ACESSO_SEM_ORGANIZACAO_ATIVA` | 403 | RF02 |
| `ACESSO_NEGADO` | 403 | RF02, RF04 |
| `ACESSO_SEGUNDO_FATOR_OBRIGATORIO` | 403 | RF05 |
| `ORGANIZACAO_BLOQUEADA` | 403 | RF03 (também usado pela 009 e pela 010) |
| `ORGANIZACAO_NAO_ENCONTRADA` | 404 | RF07 |
| `ORGANIZACAO_MEMBRO_NAO_ENCONTRADO` | 404 | membro de outra organização ou inexistente |
| `ORGANIZACAO_MEMBRO_JA_ATIVO` | 409 | reativar membro ativo |
| `ORGANIZACAO_MEMBRO_JA_DESATIVADO` | 409 | desativar membro desativado |
| `ORGANIZACAO_SEM_ADMIN_ATIVO` | 422 | RF14 |
| `ORGANIZACAO_CONVITE_NAO_ENCONTRADO` | 404 | convite de outra organização ou inexistente |
| `ORGANIZACAO_CONVITE_INVALIDO` | 400 | RF21 e aceite com token ruim |
| `ORGANIZACAO_CONVITE_JA_MEMBRO` | 409 | RF17, aceite com membro existente |
| `ORGANIZACAO_CONVITE_PENDENTE_EXISTENTE` | 409 | RF17 |
| `ORGANIZACAO_CONVITE_NAO_PENDENTE` | 409 | RF18, RF19 |
| `ORGANIZACAO_CONVITE_REENVIO_MUITO_CEDO` | 429 | RF18 |
| `ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE` | 403 | RF22, RF23 |
| `ORGANIZACAO_LIMITE_CONVITES` | 422 | RF17 |
| `NOTIFICACAO_NAO_ENCONTRADA` | 404 | RF26 |

**Auditoria** (porta `RegistradorAuditoria` da 001, mesma transação da ação): ações
`organizacao.editada`, `membro.perfil_alterado`, `membro.desativado`, `membro.reativado`,
`membro.removido`, `convite.criado`, `convite.reenviado`, `convite.cancelado`,
`convite.aceito`, com `recurso_tipo` `organizacao`, `membro` ou `convite` e `dados` sem
token e com documento mascarado.

**Contratos para outros módulos (casos de uso exportados)**

- `CriarNotificacaoCasoDeUso.executar({ organizacaoId: string | null, tipo, titulo,
  mensagem, link?: string, referencia: { tipo: string, id: string }, destinatarios:
  { usuarioIds: string[] } | { permissao: string } | { perfilPlataforma: 'SUPER_ADMIN' |
  'SUPORTE' }, chaveDeduplicacao?: string })`. `tipo` segue `<modulo>.<evento>` em
  minúsculas (`pedido.codigo_recebido`, `pedido.expirado`, `carteira.recarga_confirmada`,
  `pagamentos.recarga_em_analise`, `meta.reautorizacao_necessaria`,
  `landing.perto_de_vencer`, `provedores.saldo_baixo`, `integracoes.webhook_desativado`).
  `link` é caminho relativo do app (começa com `/`). `chaveDeduplicacao` padrão
  `<tipo>:<referencia.tipo>:<referencia.id>`. Título até 120, mensagem até 500 caracteres.
- `ConsultarSituacaoOrganizacaoCasoDeUso.executar(organizacaoId)` →
  `{ status: 'ATIVA' | 'BLOQUEADA' }`.
- `ConsultarMembroCasoDeUso.executar({ organizacaoId, usuarioId })` →
  `{ perfil, status } | null`.
- `ListarUsuariosComPermissaoCasoDeUso.executar({ organizacaoId, permissao })` →
  `usuarioId[]` (membros ativos).
- `ObterAcessoDoUsuarioCasoDeUso.executar({ usuarioId, organizacaoId, perfilPlataforma,
  doisFatoresAtivo, segundoFatorVerificado })` → `{ permissoes, exigeSegundoFator,
  permissoesPlataforma }`.

### Modelo de dados

`prisma/schema/organizacoes.prisma` (acrescenta à 002):

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `convites` | `id`, `organizacao_id` FK, `email`, `perfil` (`PerfilMembro`), `status` (`PENDENTE`/`ACEITO`/`CANCELADO`), `token_hash`, `expira_em`, `envios` int, `ultimo_envio_em`, `convidado_por_usuario_id` FK, `aceito_por_usuario_id` null FK, `aceito_em` null, `cancelado_em` null, `criado_em`, `atualizado_em` | `unique(token_hash)`; índice único parcial `(organizacao_id, email) WHERE status = 'PENDENTE'` (SQL na migração); índice `(organizacao_id, status, criado_em)` |

Situação exibida `EXPIRADO` = `status = PENDENTE` e `expira_em <= agora` (calculada no
domínio, sem job de expiração).

`prisma/schema/notificacoes.prisma`:

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `notificacoes` | `id`, `usuario_id` FK, `organizacao_id` null FK, `tipo` text, `titulo`, `mensagem`, `link` null, `referencia_tipo`, `referencia_id`, `chave_deduplicacao`, `lida_em` null, `criado_em` | `unique(usuario_id, chave_deduplicacao)`; índice `(usuario_id, organizacao_id, criado_em DESC)`; índice parcial `(usuario_id) WHERE lida_em IS NULL` (SQL na migração); índice `criado_em` (limpeza) |

`organizacoes` e `membros` não mudam de forma (já têm status, perfil e
`ultimo_acesso_em`).

**Fila** `notificacoes-manutencao`: Job Scheduler `limpar-notificacoes` diário (cron
`30 3 * * *`, fuso `America/Sao_Paulo`), apaga em lotes de 1 000 (RF27). Fila própria para
não dividir a fila `manutencao` da 001 entre processadores.

Migração local: `pnpm prisma migrate dev --name organizacoes_equipe` (consolidação para o
primeiro deploy é tarefa de release, DP-17).

### Integrações externas

Nenhuma nova. E-mail pela fila da 002 (Mailpit local, SES em produção).

### Configuração (novas variáveis; nomes, sem valores reais)

`CONVITE_VALIDADE_SEGUNDOS` (604800), `CONVITE_REENVIO_INTERVALO_SEGUNDOS` (60),
`CONVITES_PENDENTES_MAXIMO` (50), `SSE_HEARTBEAT_SEGUNDOS` (25),
`NOTIFICACOES_RETENCAO_DIAS` (90). Entram no esquema Zod e no exemplo de ambiente.

### Seed local (extensão)

Na "Organização Exemplo": um convite `PENDENTE` para um e-mail de teste com perfil
`OPERADOR` (o token não é exibido; serve para a tela de convites) e três notificações de
exemplo para o Admin (`pedido.codigo_recebido`, `carteira.recarga_confirmada`,
`pedido.expirado`), uma já lida. Idempotente.

## Dependências

- Spec 001 (fundação) e spec 002 (identidade, núcleo de organizações, e-mail).
- Nenhuma biblioteca nova (SSE pelo `@Sse()` do NestJS e `rxjs`, já dependência do Nest).
- Specs 004 a 010 consomem `@ExigePermissao()`, o catálogo e `CriarNotificacaoCasoDeUso`.

## Decisões técnicas (ADRs)

### ADR-001 — Permissões nomeadas num catálogo de domínio, não perfis nas rotas (atende: RF01, RF02, RF04, RF06)
- **Contexto:** a matriz do PRD (DP-08) mistura ações e perfis; várias specs precisam
  proteger rotas e o app precisa saber o que mostrar.
- **Decisão:** catálogo único de permissões `<area>:<acao>` com perfis e exigência de 2FA;
  rotas declaram permissão, nunca perfil; `SessaoAtual` devolve as permissões utilizáveis.
- **Motivo:** muda a matriz num lugar só; o app esconde botões pela mesma fonte da API.
  Descartado: `@Perfis('ADMIN')` nas rotas (espalha a matriz), tabela de permissões no
  banco (sem necessidade de editar em tempo de execução).
- **Consequências:** perfis personalizados exigiriam outra spec.

### ADR-002 — 2FA exigida nas permissões exclusivas do Admin e em toda a plataforma (atende: RF05, RF06)
- **Contexto:** RF-AUT-09 diz que Admin e perfis da plataforma precisam de 2FA "para
  acessar essas áreas", sem definir quais. Todo cadastro novo vira Admin da própria
  organização (RF-ORG-01); exigir 2FA para tudo impediria a primeira compra.
- **Decisão:** exigem 2FA as permissões que só o Admin tem (`organizacao:editar`,
  `equipe:gerenciar`, `meta:gerenciar`, `integracoes:gerenciar`) e todas as `plataforma:*`.
  Ações que o Admin divide com Operador ou Financeiro (comprar, recarregar, ver) não
  exigem. A sessão precisa ter passado pelo segundo fator, não basta a 2FA estar ativa.
- **Motivo:** protege o que dá controle da conta (equipe, chaves de API, BM da Meta) sem
  barrar a primeira compra. Descartado: exigir 2FA para qualquer rota do Admin (atrito na
  ativação do cliente), exigir só na plataforma (equipe e chaves sem proteção).
- **Consequências:** o app mostra o aviso pelo `exigeSegundoFator`; registrar no PRD como
  interpretação do RF-AUT-09.

### ADR-003 — Aceite de convite no próprio cadastro da 002 (atende: RF23)
- **Contexto:** o convidado sem conta precisa criar conta e entrar na organização; o
  cookie de sessão é escrito pela apresentação da 002, e a fronteira de camadas (ADR-001.19
  da 001) impede a apresentação de um módulo de usar a de outro.
- **Decisão:** `POST /v1/autenticacao/cadastro` aceita `tokenConvite`; a 002 chama a porta
  `ConvitesPorta` (implementada com casos de uso de `organizacoes`); o e-mail fica
  confirmado porque o token prova a posse da caixa.
- **Motivo:** uma rota de cadastro só, o cookie continua num lugar só, Turnstile e limite
  já aplicados. Descartado: rota `aceitar-com-cadastro` em `organizacoes` (duplicaria a
  escrita do cookie), exigir conta antes do convite (dois e-mails para o convidado).
- **Consequências:** o convidado também ganha a organização inicial (regra da 002); o app
  mostra as duas na troca de organização.

### ADR-004 — Desativar ou remover membro encerra todas as sessões do usuário (atende: RF11, RF13)
- **Contexto:** RF-AUT-12 manda encerrar "todas as sessões" ao desativar ou remover; a
  sessão não é por organização.
- **Decisão:** chamar `EncerrarSessoesDoUsuarioCasoDeUso` depois do commit, mesmo que o
  usuário seja membro de outras organizações; a guarda também confere o membro a cada
  requisição.
- **Motivo:** leitura literal do PRD e corte imediato do acesso. Descartado: encerrar só
  as sessões com aquela organização ativa (deixa a sessão viva para trocar de organização;
  a guarda já cobre, mas foge do texto do PRD).
- **Consequências:** o usuário precisa entrar de novo para usar as outras organizações.

### ADR-005 — Remover apaga o vínculo; histórico fica na auditoria (atende: RF13)
- **Decisão:** `DELETE` da linha de `membros`; pedidos e lançamentos guardam o
  `usuario_id` (não o membro), então nada se perde; a auditoria guarda quem era e o perfil.
- **Motivo:** permite convidar a mesma pessoa de novo sem estado intermediário.
  Descartado: status `REMOVIDO` (terceiro estado sem uso no PRD).
- **Consequências:** a listagem de pedidos por usuário continua mostrando o nome pelo
  `usuario_id`.

### ADR-006 — Regra do último Admin com bloqueio da organização (atende: RF14)
- **Decisão:** toda ação que pode reduzir Admins ativos bloqueia a linha da organização
  (`SELECT ... FOR UPDATE`) antes de contar; conta só membros `ADMIN` `ATIVO` com usuário
  `ATIVO`.
- **Motivo:** dois Admins rebaixando um ao outro ao mesmo tempo não podem deixar a
  organização sem Admin. Descartado: contar sem bloqueio (condição de corrida),
  restrição no banco (regra depende de duas tabelas).

### ADR-007 — Notificação síncrona e deduplicada; sem SSE para notificação da plataforma (atende: RF24, RF30)
- **Contexto:** a 007, a 008 e a 009 chamam `CriarNotificacao`; o hub da 001 só tem canal
  por organização.
- **Decisão:** caso de uso síncrono que participa da transação de quem chama, com
  `ON CONFLICT DO NOTHING` pela chave de deduplicação; `notificacao.criada` só para
  notificações com organização. Notificações da plataforma (ex.: saldo baixo de provedor)
  aparecem no próximo `GET /v1/notificacoes` (o app consulta ao abrir e a cada 60 s no
  painel).
- **Motivo:** sem fila extra; retentativa de quem chama não duplica. Descartado: fila
  `notificacoes-app` (complexidade sem ganho, a gravação é local), canal de usuário no
  hub (mudaria a 001).
- **Consequências:** o tipo é texto livre `<modulo>.<evento>`; cada spec documenta os seus.

### ADR-008 — SSE com `@Sse()` do NestJS e revalidação no batimento (atende: RF29 a RF31)
- **Decisão:** `@Sse()` com `Observable`; batimento `ping` a cada 25 s (abaixo do tempo
  ocioso típico de proxies, 60 s); a cada batimento revalida sessão, membro e organização
  ativa; eventos com `usuarioId` filtrados no servidor.
- **Motivo:** recurso nativo do framework, sem biblioteca; acesso cortado em até 25 s
  depois de desativação ou troca de organização. Descartado: WebSocket (mais infraestrutura
  sem necessidade de canal de volta), revalidar a cada evento (custo em rajadas).
- **Consequências:** o app reconecta com espera crescente e recarrega o estado.

> ADRs 009 a 018: decisões tomadas na execução (sdd-exec, 03/12/2026), sem consulta ao
> Gabriel, pela opção mais simples e segura.

### ADR-009 — Ordem das guardas globais pela ordem dos módulos; guarda falha fechada (atende: RF02)
- **Contexto:** a `PermissaoGuarda` lê o `req.contexto` preenchido pela `SessaoGuarda` da 002;
  o NestJS roda as `APP_GUARD` na ordem em que os módulos são registrados.
- **Decisão:** o `AppModulo` importa `IdentidadeModulo` antes de `OrganizacoesModulo` e
  `NotificacoesModulo` (comentário no código); rota com `@ExigePermissao` sem `usuarioId` ou
  `sessaoId` no contexto recebe 401 `IDENTIDADE_NAO_AUTENTICADO`; toda recusa gera `warn` com
  rota, permissões e motivo.
- **Motivo:** sem guarda composta nem dependência da apresentação de outro módulo.
  Descartado: uma guarda única na identidade (puxaria o catálogo para fora de `organizacoes`).
- **Consequências:** quem reordenar os imports do `AppModulo` quebra a autorização; os testes
  de integração cobrem.

### ADR-010 — Nomes das permissões no compartilhado, catálogo em `organizacoes` (atende: RF01, RF04)
- **Decisão:** a lista de nomes (`PERMISSOES_ORGANIZACAO`, `PERMISSOES_PLATAFORMA`) e o
  decorator ficam em `compartilhado`; perfis e 2FA ficam no `CATALOGO_PERMISSOES` do domínio
  de `organizacoes`. Rota que mistura permissão de organização e de plataforma lança erro na
  subida.
- **Motivo:** a apresentação de todos os módulos usa o decorator sem importar `organizacoes`
  (fronteira da ADR-001.19); o erro de configuração aparece no boot, não em produção.

### ADR-011 — Rotas que gravam a sessão ficam na identidade; ciclos com `forwardRef` (ajusta ADR-002.16) (atende: RF07, RF22, RF23)
- **Contexto:** o design colocava `TrocarOrganizacaoAtiva` em `organizacoes`, mas a sessão é
  da identidade, e a 002 deixou o `forwardRef` para a 003 se precisasse.
- **Decisão:** `PUT /v1/sessao/organizacao-ativa` e `POST /v1/convites/aceitar` ficam no
  controlador de sessões da identidade, com `TrocarOrganizacaoAtivaCasoDeUso` e
  `AceitarConviteNaSessaoCasoDeUso` usando as portas `ORGANIZACOES_DO_USUARIO` e `CONVITES`;
  `organizacoes` usa a identidade por `UsuariosPorta` e `SessoesPorta`, e `notificacoes` usa as
  duas; os três módulos se importam com `forwardRef`. Novos casos de uso exportados pela
  identidade: `BuscarUsuarioPorEmail` e `ListarUsuariosPorPerfilPlataforma`.
- **Motivo:** quem grava sessão e cookie continua num módulo só (como na ADR-003).
  Descartado: duplicar a gravação da sessão em `organizacoes`.

### ADR-012 — Bloqueio da organização com `$queryRaw` (atende: RF14)
- **Decisão:** `SELECT id FROM organizacoes WHERE id = $1 FOR UPDATE` com `$queryRaw`
  parametrizado no repositório, em vez do TypedSQL `bloquear-organizacao.sql` do plano.
- **Motivo:** uma consulta de uma linha não justifica o passo extra de geração do TypedSQL (que
  precisa de banco no `prisma generate --sql`). O template do Prisma já parametriza.

### ADR-013 — Token e e-mail de convite (atende: RF16, RF18)
- **Decisão:** `organizacoes` tem o seu `GeradorTokenConvite` (32 bytes `base64url` e SHA-256);
  modelo de e-mail `CONVITE` nas notificações, com o link como parâmetro sensível (cifrado no
  job) e `jobId` `email-CONVITE-<id>-<envios>`, para cada reenvio virar um job novo; a validade
  aparece no horário de Brasília.
- **Motivo:** sem depender do gerador da identidade; o token nunca fica em texto no Redis.

### ADR-014 — Acesso: usuário ativo conta para o último Admin; bloqueio zera permissões (atende: RF03, RF06, RF14)
- **Decisão:** a regra do último Admin consulta o status do usuário por `UsuariosPorta`; com a
  organização `BLOQUEADA` ou o membro `DESATIVADO`, a `SessaoAtual` traz `permissoes: []`.
- **Motivo:** um Admin com usuário bloqueado não administra; o app não mostra ação que a API
  recusaria.

### ADR-015 — Convites: limite só dos vigentes; cadastro com `tokenConvite` (atende: RF17, RF23)
- **Decisão:** o limite de 50 conta só pendentes dentro da validade; ao convidar de novo um
  e-mail com pendente vencido, o antigo vira `CANCELADO` na mesma transação. No cadastro da
  002, o parâmetro interno `emailJaConfirmado` deu lugar a `tokenConvite`: o caso de uso valida
  o convite antes e o aceita na mesma transação da criação do usuário e da organização inicial.
- **Motivo:** convite vencido não ocupa vaga nem bloqueia o índice único parcial; aceitar e
  criar a conta são atômicos.

### ADR-016 — Notificações: chave diária dos avisos de provedor; erro de programação vira 500 (atende: RF24, RF26, RF28; ajusta ADR-005.10)
- **Decisão:** `NotificadorNotificacoesAdaptador` substitui o adaptador de log da 005: chama
  `CriarNotificacao` com `{ perfilPlataforma: "SUPER_ADMIN" }`, sem organização, e chave
  `<tipo>:provedor:<codigo>:<AAAA-MM-DD>`; a porta `NotificadorPlataforma` ganhou o campo
  `provedor`. Notificação mal formada lança `ErroNotificacaoInvalida` (500, nunca 400).
  Marcar como lida confere só o dono, não a organização ativa.
- **Motivo:** o mesmo aviso não se repete no dia, mas volta se o problema voltar; texto e tipo
  vêm do código, não do usuário.

### ADR-017 — Revalidação do SSE pela `ValidarSessao` da 002 (atende: RF29 a RF31)
- **Decisão:** cada batimento chama `ValidarSessaoCasoDeUso` (a mesma regra da guarda) e
  `ConsultarMembro`; erro inesperado (Redis, banco) fecha o fluxo sem `sessao.encerrada`, para o
  `EventSource` reconectar. A limpeza diária roda na fila própria `notificacoes-manutencao`
  (03:30, horário de Brasília).
- **Motivo:** uma regra só de sessão válida. Consequência aceita: a revalidação renova o último
  uso, então a sessão não expira por inatividade enquanto o SSE estiver aberto.

### ADR-018 — Migração gerada sem banco (atende: plano, passo 3)
- **Contexto:** o Docker local ficou parado durante a execução, por decisão do Gabriel.
- **Decisão:** `migration.sql` de `organizacoes_equipe` gerado com `prisma migrate diff` entre o
  schema anterior e o novo, mais os índices parciais à mão; testes de integração escritos e não
  executados.
- **Consequências:** rodar `pnpm prisma migrate dev` (sem mudanças pendentes esperadas) e
  `pnpm test:integration` quando o Docker voltar.

## Riscos e trade-offs

- Encerrar todas as sessões ao desativar em uma organização incomoda quem é de várias →
  aceito pelo texto do PRD; mensagem clara no app.
- Notificação da plataforma sem tempo real → consulta a cada 60 s no painel; aceitável
  para saldo baixo de provedor.
- Proxy do EasyPanel pode bufferizar SSE → cabeçalho `X-Accel-Buffering: no` e
  `no-transform`; conferir no primeiro deploy (tarefa do Gabriel).
- Mover `Documento` para o compartilhado mexe em código da 002 → mudança mecânica coberta
  pelos testes existentes.
- Convite consultável revela que existe conta com o e-mail → só a quem tem o token (que
  chegou nessa caixa de e-mail).

## Critérios de aceitação

Unitários (Jest, portas falsas) e de integração (Testcontainers com PostgreSQL e Redis;
`EnviadorEmail` falso; sessões criadas pelos casos de uso da 002).

- [ ] (RF01) O teste de contrato DEVE comparar o catálogo com a tabela desta spec: 16
  permissões, perfis e 2FA exatamente como listados. (unitário)
- [ ] (RF02) Operador chamando rota `equipe:gerenciar` DEVE receber 403 `ACESSO_NEGADO`;
  sessão sem organização ativa chamando `pedidos:ler` DEVE receber 403
  `ACESSO_SEM_ORGANIZACAO_ATIVA`; membro `DESATIVADO` DEVE receber 403 `ACESSO_NEGADO`.
  (integração)
- [ ] (RF03) Com a organização `BLOQUEADA` (gravada direto no banco de teste), qualquer
  rota `organizacao:*`/`pedidos:*` DEVE responder 403 `ORGANIZACAO_BLOQUEADA`. (integração)
- [ ] (RF04) Usuário sem `perfilPlataforma` em rota `plataforma:ler` DEVE receber 403
  `ACESSO_NEGADO`; Suporte com 2FA em `plataforma:ler` DEVE passar e em
  `plataforma:configurar` DEVE receber 403. (integração com rota de teste)
- [ ] (RF05) Admin sem 2FA chamando `POST /v1/convites` DEVE receber 403
  `ACESSO_SEGUNDO_FATOR_OBRIGATORIO` e conseguir `POST` numa rota `pedidos:criar` de
  teste; com 2FA ativa e sessão verificada, o convite DEVE ser criado. (integração)
- [ ] (RF06) `GET /v1/sessao` do Admin sem 2FA DEVE trazer `exigeSegundoFator: true` e
  `permissoes` sem `equipe:gerenciar`; com 2FA, com. Financeiro DEVE trazer
  `carteira:recarregar` e não `pedidos:criar`. (integração)
- [ ] (RF07) Trocar para organização em que o usuário é membro ativo DEVE devolver
  `organizacaoAtiva.id` novo e atualizar `ultimo_acesso_em`; para organização alheia DEVE
  responder 404 `ORGANIZACAO_NAO_ENCONTRADA`. (integração)
- [ ] (RF08) `PATCH /v1/organizacao` com `{ "telefone": "+5511988887777" }` DEVE alterar só
  o telefone, gravar auditoria `organizacao.editada` com `dados.campos = ["telefone"]` e
  publicar `organizacao.atualizada`; documento `11.444.777/0001-62` DEVE dar 400 com
  `campo = "documento"`. (integração)
- [ ] (RF09) `GET /v1/membros?tamanho=2` com 3 membros DEVE devolver 2 itens e `total: 3`,
  com `voce: true` só na linha do usuário da sessão. (integração)
- [ ] (RF10) Alterar Operador para Financeiro DEVE gravar auditoria com
  `dados.perfilAnterior = "OPERADOR"` e `dados.perfilNovo = "FINANCEIRO"`. (integração)
- [ ] (RF11) Desativar membro DEVE apagar do Redis todas as sessões dele; a próxima
  requisição com o cookie antigo DEVE receber 401. (integração)
- [ ] (RF12) Reativar membro ativo DEVE responder 409 `ORGANIZACAO_MEMBRO_JA_ATIVO`.
  (integração)
- [ ] (RF13) Remover membro DEVE apagar a linha de `membros`, encerrar as sessões e gravar
  `membro.removido` com o perfil; o mesmo e-mail DEVE poder ser convidado de novo.
  (integração)
- [ ] (RF14) Com um só Admin, rebaixar a si mesmo, desativar-se ou remover-se DEVE
  responder 422 `ORGANIZACAO_SEM_ADMIN_ATIVO`; com dois Admins, duas requisições
  simultâneas em que cada um rebaixa o outro DEVEM terminar com exatamente uma 200 e uma
  422. (unitário da política + integração concorrente)
- [ ] (RF15) Alterar perfil DEVE publicar `organizacao.atualizada` recebido por um
  assinante do canal da organização. (integração)
- [ ] (RF16) Criar convite DEVE gravar `token_hash` (não o token), `expira_em` = agora + 7
  dias (relógio falso) e enfileirar `email-CONVITE-<id>-1` cujo `job.data` não contém o
  token em texto. (integração)
- [ ] (RF17) Convidar e-mail de membro desativado DEVE dar 409
  `ORGANIZACAO_CONVITE_JA_MEMBRO`; convidar duas vezes o mesmo e-mail DEVE dar 409
  `ORGANIZACAO_CONVITE_PENDENTE_EXISTENTE`; com convite vencido, o novo DEVE ser criado e o
  antigo ficar `CANCELADO`; o 51º pendente DEVE dar 422 `ORGANIZACAO_LIMITE_CONVITES`.
  (integração)
- [ ] (RF18) Reenviar DEVE invalidar o token anterior (consultar com ele dá 400) e
  incrementar `envios`; reenviar de novo em 30 s DEVE dar 429
  `ORGANIZACAO_CONVITE_REENVIO_MUITO_CEDO`. (integração)
- [ ] (RF19) Cancelar convite aceito DEVE dar 409 `ORGANIZACAO_CONVITE_NAO_PENDENTE`.
  (integração)
- [ ] (RF20) Convite pendente com `expira_em` no passado DEVE aparecer com
  `situacao: "EXPIRADO"` e o filtro `situacao=EXPIRADO` DEVE trazê-lo. (unitário +
  integração)
- [ ] (RF21) Consultar token válido de e-mail sem conta DEVE trazer `contaExistente: false`;
  token aleatório, vencido, cancelado ou aceito DEVE dar a mesma resposta 400
  `ORGANIZACAO_CONVITE_INVALIDO`; a 11ª consulta no minuto pelo mesmo IP DEVE dar 429.
  (integração)
- [ ] (RF22) Aceitar com a conta do mesmo e-mail DEVE criar o membro, deixar o convite
  `ACEITO`, trocar a organização ativa e gravar `convite.aceito`; com outro e-mail DEVE dar
  403 `ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE` sem criar membro. (integração)
- [ ] (RF23) Cadastro com `tokenConvite` e mesmo e-mail DEVE responder 201 com
  `emailConfirmado: true`, duas organizações em `organizacoes` e a do convite como ativa;
  com e-mail diferente DEVE dar 403 e não criar usuário. (integração)
- [ ] (RF24) `CriarNotificacaoCasoDeUso` com `{ permissao: "carteira:recarregar" }` numa
  organização com Admin, Operador e Financeiro DEVE criar 2 notificações (Admin e
  Financeiro); chamar de novo com a mesma referência NÃO DEVE criar outras; com a
  transação de quem chama revertida, nada DEVE ficar gravado nem publicado. (integração)
- [ ] (RF25) `GET /v1/notificacoes` DEVE trazer só as do usuário na organização ativa (e as
  sem organização), em ordem decrescente, com `totalNaoLidas` correto. (integração)
- [ ] (RF26) Marcar como lida a notificação de outro usuário DEVE dar 404
  `NOTIFICACAO_NAO_ENCONTRADA`; `marcar-todas-lidas` DEVE zerar `totalNaoLidas`.
  (integração)
- [ ] (RF27) Com relógio falso, a limpeza DEVE apagar a notificação de 91 dias e manter a
  de 89. (integração)
- [ ] (RF28) O domínio `Notificacao` DEVE recusar título acima de 120 caracteres, mensagem
  acima de 500 e `link` que não comece com `/` ou comece com `//`; cada spec que cria
  notificação tem critério próprio conferindo que o texto não leva código, PIN ou token
  (ex.: 006 RF de notificação). (unitário)
- [ ] (RF29) Um cliente SSE de teste DEVE receber `pedido.atualizado` publicado no canal da
  organização e um `ping` a cada batimento (batimento de 1 s no teste). (integração)
- [ ] (RF30) `notificacao.criada` com `usuarioId` do Admin NÃO DEVE chegar à conexão do
  Operador da mesma organização. (integração)
- [ ] (RF31) Depois de desativar o membro, o fluxo dele DEVE receber `sessao.encerrada` e
  fechar no próximo batimento; o número de assinantes do hub DEVE voltar a zero.
  (integração)
- [ ] (RNF01) A guarda DEVE emitir uma única consulta SQL por requisição (contador de
  consultas do Prisma no teste). (integração)

## Plano de implementação

1. Mover `Documento` para `compartilhado/dominio` e ajustar imports da 002 (testes verdes).
2. `CatalogoPermissoes`, erros `ACESSO_*`/`ORGANIZACAO_*`, `PoliticaUltimoAdmin`,
   `Telefone`, `Convite` com testes unitários.
3. Schema `convites` e `notificacoes`, índices parciais em SQL, migração local
   `organizacoes_equipe`.
4. Repositórios Prisma e TypedSQL `bloquear-organizacao.sql`.
5. `@ExigePermissao`, `PermissaoGuarda` (global, depois da `SessaoGuarda`), verificação de
   escopo único na subida, `AvaliarPermissaoCasoDeUso`, `ObterAcessoDoUsuarioCasoDeUso` e
   extensão da `SessaoAtual`.
6. Troca de organização ativa e controlador.
7. Organização (consultar, editar) e membros (listar, perfil, desativar, reativar,
   remover) com auditoria e `organizacao.atualizada`.
8. Convites (criar, listar, reenviar, cancelar, consultar, aceitar) + modelo de e-mail
   `CONVITE` + `tokenConvite` no cadastro da 002 (`ConvitesPorta`).
9. Notificações: domínio, `CriarNotificacaoCasoDeUso`, listagem, marcar lida, fila
   `notificacoes-manutencao`.
10. `EventosControlador` (`@Sse`) com filtro por usuário e revalidação.
11. Casos de uso exportados para 007 a 010 (`ConsultarSituacaoOrganizacao`,
    `ConsultarMembro`, `ListarUsuariosComPermissao`).
12. Extensão do seed local; esquemas com `.meta({ id })`; `pnpm openapi:exportar`.
13. `pnpm check` e `pnpm test:integration` verdes; propagar ADRs ao `.spec/prd.md`.

## Skills relacionadas

- `.agents/skills/autenticacao-organizacoes/` — perfis, organizações, convites, 2FA.
- `.agents/skills/seguranca/` — autorização, falha fechada, tokens, LGPD.
- `.agents/skills/arquitetura/` — portas entre módulos, um caso de uso por classe.
- `.agents/skills/database/` — bloqueio de linha, índices parciais, migração.
- `.agents/skills/filas-tarefas/` — fila `notificacoes-manutencao`, Job Scheduler.
- `.agents/skills/logs-erros/` — catálogos `ACESSO_*`, `ORGANIZACAO_*`, `NOTIFICACAO_*`.
- `.agents/skills/tecnologias/nestjs/`, `tecnologias/prisma/`, `tecnologias/redis/`,
  `tecnologias/bullmq/`, `tecnologias/jest/`, `tecnologias/testcontainers/`.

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
