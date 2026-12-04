# Spec 002 — Identidade e acesso

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`). Escrita sem rodada de perguntas, por ordem do Gabriel (02/12/2026):
> as lacunas foram decididas pela recomendação técnica e estão registradas como ADR.

| Campo | Valor |
|-------|-------|
| ID | 002 |
| Slug | `identidade-acesso` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-03 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Permitir que pessoas criem conta (e-mail e senha ou Google), confirmem o e-mail, entrem
com proteção contra robôs e segundo fator, recuperem a senha e controlem as próprias
sessões, para que todo o resto do WabazSMS (pedidos, carteira, equipe) tenha um usuário
autenticado e confiável por trás de cada ação (RF-AUT-01 a RF-AUT-12, RF-NOT-01).

## Contexto

A spec 001 (fundação) entrega configuração Zod, logger Pino, `ErroDominio` + Problem
Details, `Dinheiro`, porta de UUID v7, relógio, criptografia AES-256-GCM, Prisma com
schema multi-arquivo (`prisma/schema/<modulo>.prisma`), Redis, BullMQ, idempotência,
limitação de requisições reutilizável, guarda de `Origin`, hub SSE por organização,
`PublicadorEventos`, porta `EnviadorEmail` (SMTP/Mailpit e SES), auditoria
(`RegistradorAuditoria`), saúde, OpenAPI, compose e seed local extensível. Esta spec usa
esses componentes e não os recria; os nomes citados aqui seguem a 001 e, se o código da
001 tiver nome diferente, prevalece o código.

Esta é a primeira spec de negócio: sem ela nenhuma rota de cliente funciona. Ela também
cria o **núcleo** do módulo `organizacoes` (tabelas `organizacoes` e `membros`, criação
da organização inicial e listagem das organizações do usuário), porque a sessão precisa
da organização ativa e o RF-ORG-01 acontece na confirmação do cadastro (ver ADR-002). A
gestão de equipe, convites, permissões, troca de organização ativa, notificações no app e
o endpoint SSE ficam na spec 003.

Decisões provisórias do PRD aplicadas: DP-16 (Turnstile com chaves de teste e Google
desativado sem credenciais no local), DP-21 (cadastro pelo Google), DP-22 (prazos e
limites).

## Escopo

**Dentro do escopo**
- Cadastro por e-mail e senha com nome, e-mail, senha e CPF ou CNPJ com dígitos
  verificadores validados; Turnstile obrigatório.
- Confirmação de e-mail por link de uso único (24 h) e reenvio do e-mail.
- Criação da organização inicial com o usuário como Admin quando a conta fica completa
  (e-mail confirmado e documento informado) — RF-ORG-01.
- Login por e-mail e senha com Turnstile, limite por IP e por conta.
- Login e cadastro com Google (OIDC + PKCE, `openid-client`), vínculo só com e-mail
  verificado, completar cadastro (documento) e desativação automática sem credenciais.
- 2FA por TOTP com 10 códigos de recuperação: configurar, ativar, desativar, gerar novos
  códigos; desafio de segundo fator no login.
- Redefinição de senha por link de uso único (30 min).
- Sessão no Redis com cookie `wabazsms_sessao`: criar, renovar por uso, listar, encerrar
  uma, encerrar as outras, sair; encerramento de todas as sessões de um usuário como
  serviço para outros módulos (RF-AUT-12).
- `GET /v1/sessao` com usuário atual, organizações, organização ativa, perfil e flags.
- Guarda global de sessão (falha fechada) e decorators `@Publica()`, `@ApenasSessao()`,
  `@ExigeContaVerificada()` e `@UsuarioAtual()`.
- Perfis de plataforma (`SUPER_ADMIN`, `SUPORTE`) como atributo do usuário e o comando
  `pnpm admin:definir-perfil` para criar o primeiro Super Admin.
- E-mails transacionais desta spec (RF-NOT-01): confirmação de cadastro, redefinição de
  senha, senha alterada e alerta de 2FA alterada, pela fila `notificacoes-email`.
- Seed local: usuários de teste (Super Admin, Suporte, Admin, Operador, Financeiro) e a
  organização de exemplo.

**Fora do escopo**
- Convites, gestão de membros, matriz de permissões, `@ExigePermissao`, exigência de 2FA
  por perfil (RF-AUT-09), troca de organização ativa, notificações no app e
  `GET /v1/eventos` (spec 003).
- Bloqueio e desbloqueio de usuário ou organização pelo Super Admin (spec 010; ela usa o
  serviço de encerrar sessões desta spec).
- Chaves de API e autenticação por `Authorization: Bearer` (spec 009).
- Alteração de senha com a sessão aberta (o usuário usa a redefinição), alteração de
  e-mail, alteração de nome, exclusão de conta pelo próprio usuário.
- Vincular o Google manualmente a partir da tela de conta (o vínculo acontece só no
  login, RF-AUT-04).
- Verificação de senha vazada em base externa (ex.: Have I Been Pwned).
- Turnstile no retorno do Google (DP-21) e no reenvio de confirmação (rota autenticada,
  coberta por limite de requisições).
- Retenção de 6 meses dos registros de acesso por requisição (log HTTP da fundação; a
  guarda é configuração de infraestrutura).

## Histórias de usuário

- **HU01** — Como visitante, quero criar uma conta com e-mail, senha e CPF ou CNPJ, para
  comprar números de WhatsApp no WabazSMS.
- **HU02** — Como visitante, quero entrar ou me cadastrar com a minha conta Google, para
  não precisar de outra senha.
- **HU03** — Como usuário, quero confirmar o meu e-mail, para liberar compras, recargas e
  landings e ganhar a minha organização.
- **HU04** — Como usuário, quero proteger a minha conta com um aplicativo autenticador e
  ter códigos de recuperação, para que só eu consiga entrar.
- **HU05** — Como usuário que esqueceu a senha, quero receber um link para criar outra,
  para voltar a acessar a conta.
- **HU06** — Como usuário, quero ver e encerrar as minhas sessões abertas, para expulsar
  um acesso que não reconheço.
- **HU07** — Como app do WabazSMS, quero consultar quem está logado, em quais
  organizações e com que perfil, para montar a interface certa.
- **HU08** — Como Gabriel (operador da plataforma), quero promover uma conta a Super Admin
  por comando, para administrar a plataforma desde o primeiro deploy.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Visitante | Cadastra-se, entra, pede redefinição de senha. |
| Usuário autenticado | Confirma e-mail, completa cadastro, gerencia 2FA e sessões. |
| Super Admin / Suporte | Usuário com `perfilPlataforma`; nesta spec só recebe o atributo. |
| Operador da plataforma (Gabriel) | Roda o comando `pnpm admin:definir-perfil`. |
| App (`wabazsms-app`) | Consome as rotas, mostra o widget Turnstile e as telas de retorno. |
| Cloudflare Turnstile, Google, servidor de e-mail | Sistemas externos atrás de portas. |
| Outros módulos | Usam a guarda, os decorators e o serviço de encerrar sessões. |

## Requisitos Funcionais (EARS)

Cadastro e confirmação

- **RF01** (HU01) — QUANDO um visitante enviar o cadastro com nome, e-mail, senha, documento
  e token Turnstile válidos, o sistema DEVE criar o usuário com a senha em argon2id, criar
  uma sessão, enviar o e-mail de confirmação e responder `201`. [RF-AUT-01, RF-AUT-05,
  RF-AUT-07]
- **RF02** (HU01) — O sistema DEVE aceitar o documento com ou sem máscara, guardar só os
  dígitos e classificá-lo como CPF (11 dígitos) ou CNPJ (14 dígitos) válido pelos dígitos
  verificadores. [RF-AUT-02]
- **RF03** (HU01) — SE o documento tiver dígitos verificadores inválidos, ou for uma
  sequência repetida (ex.: `11111111111`), ENTÃO o sistema DEVE recusar com HTTP 400 e o
  campo `documento` na lista de erros. [RF-AUT-02, DP-23]
- **RF04** (HU01) — SE a senha tiver menos de 12 ou mais de 128 caracteres, ou for igual
  ao e-mail, ENTÃO o sistema DEVE recusar com HTTP 400 e o campo `senha` na lista de erros.
- **RF05** (HU01) — SE o e-mail já pertencer a uma conta, ENTÃO o sistema DEVE recusar com
  `IDENTIDADE_EMAIL_JA_CADASTRADO` (409). (ADR-007)
- **RF06** (HU01, HU02) — SE o token Turnstile faltar, for recusado pelo Siteverify, tiver
  `action` diferente da esperada (`cadastro` ou `login`) ou, onde a checagem estiver
  ligada, `hostname` fora da lista, ENTÃO o sistema DEVE recusar com
  `IDENTIDADE_ROBO_NAO_CONFIRMADO` (403) sem executar o cadastro ou o login; se o
  Siteverify não responder, o sistema DEVE recusar da mesma forma (falha fechada).
  [RF-AUT-07]
- **RF07** (HU03) — QUANDO o usuário enviar um token de confirmação válido, não usado e
  dentro de 24 h, o sistema DEVE marcar o e-mail como confirmado e invalidar o token.
  [RF-AUT-05, DP-22]
- **RF08** (HU03) — QUANDO a conta ficar completa (e-mail confirmado e documento
  informado), o sistema DEVE criar, na mesma transação, uma organização com nome,
  documento e e-mail de contato do usuário e o usuário como membro `ADMIN` ativo.
  [RF-ORG-01] (ADR-002, ADR-003)
- **RF09** (HU03) — SE o token de confirmação for desconhecido, vencido ou já usado,
  ENTÃO o sistema DEVE responder `IDENTIDADE_TOKEN_INVALIDO` (400) sem revelar qual das
  três situações ocorreu.
- **RF10** (HU03) — QUANDO o usuário autenticado sem e-mail confirmado pedir reenvio, o
  sistema DEVE invalidar o token anterior e enviar um novo e-mail, no máximo 3 vezes por
  hora por usuário.
- **RF11** (HU03) — ENQUANTO o e-mail não estiver confirmado ou o cadastro não estiver
  completo, o sistema DEVE recusar as rotas marcadas com `@ExigeContaVerificada()`
  (criar pedido, criar recarga, publicar ou renovar landing) com
  `IDENTIDADE_EMAIL_NAO_CONFIRMADO` ou `IDENTIDADE_CADASTRO_INCOMPLETO` (403).
  [RF-AUT-06, DP-21]

Login e sessão

- **RF12** (HU01) — QUANDO o visitante enviar e-mail, senha e token Turnstile válidos de
  uma conta ativa sem 2FA, o sistema DEVE criar uma sessão nova, enviar o cookie
  `wabazsms_sessao` e responder `{ "resultado": "AUTENTICADO" }`. [RF-AUT-07, RNF-04]
- **RF13** (HU04) — QUANDO as credenciais estiverem corretas e a conta tiver 2FA ativa, o
  sistema DEVE criar um desafio de segundo fator de 5 minutos no cookie
  `wabazsms_desafio_2fa`, sem criar sessão, e responder
  `{ "resultado": "SEGUNDO_FATOR_EXIGIDO" }`. [RF-AUT-08]
- **RF14** (HU04) — QUANDO o usuário enviar um código TOTP válido ou um código de
  recuperação não usado para um desafio válido, o sistema DEVE criar a sessão com o
  segundo fator verificado, consumir o desafio e, se for código de recuperação, marcá-lo
  como usado. [RF-AUT-08]
- **RF15** (HU04) — SE o desafio receber 5 códigos errados, ENTÃO o sistema DEVE apagar o
  desafio e exigir novo login.
- **RF16** (HU01) — SE o e-mail não existir ou a senha estiver errada, ENTÃO o sistema
  DEVE responder `IDENTIDADE_CREDENCIAIS_INVALIDAS` (401) com a mesma mensagem e tempo de
  resposta equivalente nos dois casos.
- **RF17** (HU01) — SE uma conta acumular 10 falhas de login em 15 minutos, ENTÃO o
  sistema DEVE recusar novos logins dessa conta por 15 minutos com
  `IDENTIDADE_LOGIN_BLOQUEADO_TEMPORARIAMENTE` (429). [RNF-06]
- **RF18** (HU01) — SE o usuário estiver com status `BLOQUEADO`, ENTÃO o sistema DEVE
  recusar o login com `IDENTIDADE_USUARIO_BLOQUEADO` (403) depois de validar a senha.
- **RF19** (HU06) — O sistema DEVE manter cada sessão por no máximo 7 dias desde a
  criação e encerrá-la após 24 h sem uso. [DP-22]
- **RF20** (HU06) — QUANDO o usuário pedir a lista de sessões, o sistema DEVE devolver
  todas as sessões vigentes dele, com criação, último uso, expiração, IP, navegador e a
  marcação da sessão atual. [RF-AUT-11]
- **RF21** (HU06) — QUANDO o usuário encerrar uma sessão, encerrar as outras ou sair, o
  sistema DEVE apagar as sessões correspondentes no Redis imediatamente. [RF-AUT-11]
- **RF22** (HU06) — QUANDO outro módulo pedir o encerramento das sessões de um usuário
  (desativado, removido, bloqueado ou com perfil de plataforma alterado), o sistema DEVE
  apagar todas as sessões e desafios dele imediatamente. [RF-AUT-12]
- **RF23** (HU07) — O sistema DEVE recusar com `IDENTIDADE_NAO_AUTENTICADO` (401) toda
  rota que não esteja marcada como pública quando não houver sessão válida (guarda
  global, falha fechada).
- **RF24** (HU07) — QUANDO o app pedir `GET /v1/sessao`, o sistema DEVE devolver o
  usuário (com `emailConfirmado`, `cadastroCompleto`, `doisFatoresAtivo`,
  `perfilPlataforma`, `temSenha`, `googleVinculado`), as organizações em que ele é membro
  ativo, a organização ativa com o perfil dele e os dados da sessão atual.
- **RF25** (HU07) — ENQUANTO a sessão não tiver organização ativa definida e o usuário
  for membro ativo de alguma organização, o sistema DEVE adotar como ativa a de acesso
  mais recente (ou, sem acesso registrado, a mais antiga) e gravá-la na sessão.

Google

- **RF26** (HU02) — ONDE as credenciais do Google estiverem configuradas, QUANDO o
  visitante iniciar o login com Google, o sistema DEVE gerar `state`, `nonce` e
  `code_verifier` (PKCE `S256`) de uso único com validade de 10 minutos e redirecionar
  para o Google. [RF-AUT-03]
- **RF27** (HU02) — ENQUANTO as credenciais do Google não estiverem configuradas, o
  sistema DEVE informar `googleHabilitado: false` e redirecionar quem iniciar o fluxo de
  volta ao app com `erro=GOOGLE_DESATIVADO`. [DP-16]
- **RF28** (HU02) — QUANDO o Google retornar com um `id_token` válido (assinatura JWKS,
  `iss`, `aud`, `exp`, `nonce`, `state` e PKCE), o sistema DEVE: entrar na conta vinculada
  ao `sub`; ou, sem vínculo e com e-mail verificado de uma conta existente, vincular o
  `sub` a ela e entrar; ou, sem conta, criar a conta com o e-mail confirmado e sem
  documento. [RF-AUT-03, RF-AUT-04, DP-21]
- **RF29** (HU02) — SE o Google retornar e-mail não verificado e não houver vínculo pelo
  `sub`, ENTÃO o sistema DEVE recusar o vínculo e a criação de conta e redirecionar para o
  app com `erro=GOOGLE_EMAIL_NAO_VERIFICADO`. [RF-AUT-04]
- **RF30** (HU02) — QUANDO a conta do Google tiver 2FA ativa, o sistema DEVE aplicar o
  desafio de segundo fator do RF13 antes de criar a sessão. [RF-AUT-08]
- **RF31** (HU02) — QUANDO um usuário sem documento enviar um CPF ou CNPJ válido para
  completar o cadastro, o sistema DEVE gravá-lo e aplicar o RF08. [DP-21]

2FA

- **RF32** (HU04) — QUANDO o usuário sem 2FA ativa pedir a configuração, o sistema DEVE
  gerar um segredo TOTP novo (160 bits), guardá-lo cifrado como pendente e devolver o
  segredo em base32 e a URI `otpauth://`.
- **RF33** (HU04) — QUANDO o usuário confirmar a configuração com um código TOTP válido, o
  sistema DEVE ativar a 2FA, devolver 10 códigos de recuperação exibidos uma única vez,
  marcar a sessão atual como verificada, encerrar as demais sessões, enviar o e-mail de
  alerta de 2FA alterada e registrar auditoria. [RF-AUT-08, RF-NOT-01, RF-AUD-01]
- **RF34** (HU04) — QUANDO o usuário com 2FA ativa desativá-la ou gerar novos códigos de
  recuperação, informando um código TOTP ou de recuperação válido, o sistema DEVE aplicar
  a mudança, invalidar os códigos antigos quando for o caso, enviar o e-mail de alerta e
  registrar auditoria. [RF-AUT-08, RF-NOT-01]
- **RF35** (HU04) — SE um código TOTP já usado no mesmo passo de 30 s for reapresentado,
  ENTÃO o sistema DEVE recusá-lo com `IDENTIDADE_CODIGO_2FA_INVALIDO` (401).

Redefinição de senha

- **RF36** (HU05) — QUANDO alguém pedir redefinição com um e-mail e token Turnstile
  válidos, o sistema DEVE responder `202` com a mesma mensagem exista ou não a conta e,
  se ela existir e estiver ativa, enviar o link de uso único válido por 30 minutos.
  [RF-AUT-10, DP-22]
- **RF37** (HU05) — QUANDO o usuário enviar um token de redefinição válido e uma nova
  senha que respeite o RF04, o sistema DEVE trocar o hash, invalidar o token, encerrar
  todas as sessões do usuário e enviar o e-mail "senha alterada". [RF-AUT-10] (ADR-008)

Plataforma

- **RF38** (HU08) — QUANDO o operador rodar `pnpm admin:definir-perfil` com o e-mail de
  uma conta existente e o perfil `SUPER_ADMIN`, `SUPORTE` ou `NENHUM`, o sistema DEVE
  gravar o perfil de plataforma, encerrar as sessões do usuário e registrar auditoria.
- **RF39** (HU08) — SE o comando receber e-mail inexistente ou perfil desconhecido, ENTÃO
  o sistema DEVE terminar com código de saída diferente de zero e mensagem clara, sem
  alterar nada.

## Requisitos Não-Funcionais

- **RNF01** — 95% das respostas das rotas desta spec em até 300 ms, sem contar as
  chamadas ao Turnstile e ao Google (RNF-01 do PRD). O hash argon2id com os parâmetros
  padrão leva até 150 ms numa CPU do servidor.
- **RNF02** — Senhas com argon2id, memória 19 456 KiB, 2 iterações, paralelismo 1
  (OWASP Password Storage Cheat Sheet), todos configuráveis (RNF-04).
- **RNF03** — Cookie `wabazsms_sessao`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure`
  quando `NODE_ENV=production`, valor de 32 bytes aleatórios em base64url; no Redis guarda-se
  só o SHA-256 do valor (RNF-04, ADR-004).
- **RNF04** — Limites (DP-22, RNF-06): cadastro, login, segundo fator, esqueci a senha,
  início e retorno do Google: 10 por minuto por IP; falhas de login: 10 por conta em
  15 min; reenvio de confirmação: 3 por hora por usuário. Valores em configuração.
- **RNF05** — Segredo TOTP cifrado com AES-256-GCM da fundação; tokens de confirmação e de
  redefinição só em SHA-256; códigos de recuperação só em argon2id (RNF-05).
- **RNF06** — Nenhum log com senha, hash, token, segredo TOTP, código TOTP ou de
  recuperação, CPF, CNPJ, `code` do Google ou cookie (RNF-10).
- **RNF07** — Toda mensagem de erro ao usuário em português, com `codigo` e `rastreio`
  (RNF-11, ADR-017).
- **RNF08** — Cobertura de testes de 80% no módulo `identidade` e 100% nos objetos de
  valor `Documento`, `Senha` e no gerador/verificador TOTP.

## Design técnico

### Módulos e camadas

- `src/modulos/identidade/` — usuários, credenciais, sessões, 2FA, Google, tokens,
  guarda de sessão, decorators e comando de perfil de plataforma.
- `src/modulos/organizacoes/` — **núcleo** criado aqui: entidades `Organizacao` e
  `Membro`, casos de uso `CriarOrganizacaoInicialCasoDeUso` e
  `ListarOrganizacoesDoUsuarioCasoDeUso`, repositórios Prisma. A spec 003 completa o
  módulo.
- `src/modulos/notificacoes/` — **parte de e-mail** criada aqui: porta
  `EmailTransacionalPorta` (enfileirar), fila `notificacoes-email`, processador
  `EnviarEmailProcessador` e modelos de e-mail. Usa a porta `EnviadorEmail` da fundação
  para o envio efetivo (Mailpit no local, SES em produção). A spec 003 acrescenta as
  notificações no app ao mesmo módulo.

Dependências entre módulos (ADR-002): `identidade` usa `organizacoes` pelas portas
`OrganizacaoInicialPorta` e `OrganizacoesDoUsuarioPorta` (declaradas em
`identidade/aplicacao/portas/`, implementadas com os casos de uso exportados por
`OrganizacoesModulo`); a spec 003 faz `organizacoes` usar casos de uso de `identidade`
(encerrar sessões, buscar usuários, cadastro por convite). A referência mútua entre os
dois módulos Nest usa `forwardRef`, sem ciclo entre construtores de providers.

### Domínio (identidade)

- `Usuario` (entidade): `id`, `nome`, `email` (minúsculas), `senhaHash | null`,
  `documento | null`, `emailConfirmadoEm | null`, `status` (`ATIVO`, `BLOQUEADO`),
  `perfilPlataforma` (`SUPER_ADMIN`, `SUPORTE` ou nulo), `criadoEm`, `ultimoLoginEm`.
  Regras: `confirmarEmail(agora)`, `completarCadastro(documento)`,
  `estaCompleto()` (= e-mail confirmado e documento presente), `podeEntrar()`.
- `Documento` (valor): CPF/CNPJ com validação de dígitos verificadores e recusa de
  sequências repetidas; expõe `tipo`, `numero` (dígitos) e `mascarado()` para exibição
  (`***.456.789-**`).
- `Senha` (valor): política de 12 a 128 caracteres, diferente do e-mail; sem regra de
  composição (ASVS 2).
- `Email` (valor): normalização (trim, minúsculas) e formato.
- `Totp` (serviço de domínio puro): RFC 6238 com HMAC-SHA1, 6 dígitos, passo de 30 s,
  tolerância de ±1 passo, anti-reuso pelo último passo aceito; base32 RFC 4648. A
  primitiva HMAC entra por porta (`HmacPorta`), para o domínio continuar sem `node:crypto`.
- `Sessao` (entidade, persistida no Redis): `id` (UUID v7 público), `hashToken`,
  `usuarioId`, `organizacaoAtivaId | null`, `segundoFatorVerificado`, `criadaEm`,
  `ultimoUsoEm`, `expiraEm` (absoluto, 7 dias), `ip`, `agenteUsuario`. Regra
  `estaVigente(agora)` aplica 7 dias absolutos e 24 h de inatividade.
- Erros em `identidade/dominio/identidade.erros.ts` (catálogo abaixo).

### Casos de uso (identidade/aplicacao/casos-de-uso)

`CadastrarUsuarioCasoDeUso`, `ConfirmarEmailCasoDeUso`,
`ReenviarConfirmacaoEmailCasoDeUso`, `CompletarCadastroCasoDeUso`,
`EntrarComSenhaCasoDeUso`, `VerificarSegundoFatorLoginCasoDeUso`,
`IniciarLoginGoogleCasoDeUso`, `ConcluirLoginGoogleCasoDeUso`,
`ConfigurarDoisFatoresCasoDeUso`, `AtivarDoisFatoresCasoDeUso`,
`DesativarDoisFatoresCasoDeUso`, `GerarCodigosRecuperacaoCasoDeUso`,
`SolicitarRedefinicaoSenhaCasoDeUso`, `RedefinirSenhaCasoDeUso`,
`ObterSessaoAtualCasoDeUso`, `ListarSessoesCasoDeUso`, `EncerrarSessaoCasoDeUso`,
`EncerrarOutrasSessoesCasoDeUso`, `SairCasoDeUso`,
`EncerrarSessoesDoUsuarioCasoDeUso` (exportado), `DefinirOrganizacaoAtivaDaSessaoCasoDeUso`
(exportado; usado pela 003), `BuscarUsuariosPorIdsCasoDeUso` (exportado),
`DefinirPerfilPlataformaCasoDeUso` (usado pelo comando).

`CadastrarUsuarioCasoDeUso` aceita a opção interna `emailJaConfirmado` (sem rota
pública), usada pela spec 003 no aceite de convite com cadastro: o token do convite
prova a posse da caixa de e-mail.

### Portas (identidade/aplicacao/portas)

| Porta | Implementação | Observação |
|---|---|---|
| `UsuarioRepositorio` | Prisma | — |
| `IdentidadeExternaRepositorio` | Prisma | vínculo Google por `(provedor, sujeito)` |
| `FatorDoisFatoresRepositorio` | Prisma | segredo cifrado, último passo usado |
| `CodigoRecuperacaoRepositorio` | Prisma | só hash |
| `TokenVerificacaoRepositorio` | Prisma | confirmação e redefinição, só hash |
| `SessaoRepositorio` | Redis | chaves `sessao:<hash>`, índice `usuario:<id>:sessoes` |
| `DesafioSegundoFatorRepositorio` | Redis | `login:desafio:<hash>`, TTL 300 s, contador de erros |
| `TentativaOidcRepositorio` | Redis | `oauth:google:<idTentativa>`, TTL 600 s, leitura que apaga |
| `ContadorFalhasLoginPorta` | Redis | `limite:login-conta:<hashEmail>` |
| `HasherSenhaPorta` | argon2id (ADR-005) | `gerar`, `verificar`, `precisaRehash` |
| `HmacPorta` | `node:crypto` | usada pelo TOTP |
| `GeradorTokenPorta` | `node:crypto` (`randomBytes(32)` base64url + SHA-256) | tokens e cookies |
| `VerificadorRoboPorta` | Turnstile (Siteverify) | `verificar({ token, ip, acaoEsperada })` |
| `ProvedorOidcPorta` | Google com `openid-client` 6.9.1 | `montarUrlAutorizacao`, `concluir` |
| `OrganizacaoInicialPorta` | módulo `organizacoes` | cria organização + membro Admin na transação corrente |
| `OrganizacoesDoUsuarioPorta` | módulo `organizacoes` | lista membros ativos com organização e perfil |
| `EmailTransacionalPorta` | módulo `notificacoes` | enfileira e-mail depois do commit |
| Fundação | `GeradorId`, `Relogio`, `Cifrador`, `GerenciadorTransacao`, `RegistradorAuditoria` | — |

### Fluxos principais

1. **Cadastro** (`POST /v1/autenticacao/cadastro`): limite por IP → Turnstile (`cadastro`)
   → validação Zod → `Documento`, `Senha`, `Email` → transação: usuário + token de
   confirmação (hash) → commit → cria sessão (cookie) → enfileira e-mail
   `CONFIRMACAO_EMAIL` com link `APP_URL/confirmar-email?token=<token>`.
2. **Confirmação** (`POST /v1/autenticacao/email/confirmar`, pública): busca token por
   hash com bloqueio → valida → transação: confirma e-mail, invalida token e, se a conta
   ficou completa, chama `OrganizacaoInicialPorta.criar` → commit.
3. **Login com senha**: limite por IP → Turnstile (`login`) → verifica bloqueio por conta
   → busca usuário; se não existir, roda `verificar` contra um hash fixo de referência
   para igualar o tempo → falha incrementa contador → sucesso zera contador, faz rehash se
   os parâmetros mudaram → sem 2FA cria sessão; com 2FA cria desafio.
4. **Sessão**: criação gera token, grava `sessao:<sha256>` com TTL =
   `min(inatividade, expiraEm − agora)` e adiciona o hash ao SET do usuário; a guarda
   renova o TTL e o `ultimoUsoEm` no máximo uma vez por minuto por sessão. A troca de
   privilégio (login, 2FA ativada) sempre cria sessão nova (sem fixação).
5. **Guarda global `SessaoGuarda`** (`APP_GUARD`, registrada antes das guardas da 003):
   rota `@Publica()` passa; senão lê o cookie, carrega a sessão, recusa se vencida,
   carrega o usuário (status, e-mail confirmado, documento, 2FA ativa, perfil de
   plataforma), recusa se `BLOQUEADO` (e encerra as sessões), resolve a organização ativa
   (RF25) e preenche o contexto da requisição (`ContextoRequisicao`, extensão do `req.contexto` da 001: `usuarioId`,
   `sessaoId`, `organizacaoId` (organização ativa), `perfilPlataforma`, `segundoFatorVerificado`,
   `emailConfirmado`, `cadastroCompleto`, `doisFatoresAtivo`) e o contexto de log
   (`usuarioId`, `organizacaoId`). Requisição com `Authorization: Bearer` é deixada para a
   guarda da API pública (spec 009) e não usa cookie.
6. **Falha fechada**: rota sem `@Publica()`, `@ApenasSessao()` ou `@ExigePermissao()`
   (003) é recusada com 403 e log `error` (rota sem política de acesso). Até a 003, as
   rotas autenticadas desta spec usam `@ApenasSessao()`.
7. **Google**: início grava a tentativa no Redis e o cookie `wabazsms_oauth_tentativa`
   (`HttpOnly`, `SameSite=Lax`, `Path=/v1/autenticacao/google`, 600 s) e responde `302`;
   retorno lê e apaga a tentativa, chama `authorizationCodeGrant` com
   `enableNonRepudiationChecks`, monta a URL de retorno a partir de
   `GOOGLE_OAUTH_REDIRECT_URI` (nunca do `Host`) e aplica a regra de conta do RF28. O
   redirecionamento final vai sempre para `APP_URL` + caminho relativo validado
   (começa com `/`, não com `//`), nunca para URL da query.
8. **E-mails**: depois do commit, o caso de uso chama `EmailTransacionalPorta.enfileirar`
   com `{ modelo, para, parametros, parametrosSensiveis }`; `parametrosSensiveis` (o link
   com token) vai cifrado com o `Cifrador` da fundação no `job.data` e só é decifrado no
   processador. Processador: valida o job com Zod, renderiza assunto, HTML e texto do
   modelo e chama `EnviadorEmail`. `jobId` = `email-<modelo>-<idDoAssunto>`, 5 tentativas
   com backoff exponencial, `removeOnComplete: { age: 3600 }`.

### Contratos (API / dados)

Todas as rotas sob `/v1`, erros em Problem Details (`application/problem+json`), campos
em camelCase sem acento, datas ISO 8601 UTC, ids UUID v7. Rotas que mudam estado com
cookie passam pela guarda de `Origin` da fundação.

| Método e rota | Acesso | Corpo | Resposta |
|---|---|---|---|
| `GET /v1/autenticacao/opcoes` | `@Publica` | — | `200 { "googleHabilitado": false }` |
| `POST /v1/autenticacao/cadastro` | `@Publica`, limite IP | `{ nome, email, senha, documento, tokenTurnstile }` | `201` sessão + `SessaoAtual` |
| `POST /v1/autenticacao/login` | `@Publica`, limite IP | `{ email, senha, tokenTurnstile }` | `200 { resultado: "AUTENTICADO" \| "SEGUNDO_FATOR_EXIGIDO" }` |
| `POST /v1/autenticacao/segundo-fator` | `@Publica` + cookie de desafio, limite IP | `{ codigo }` ou `{ codigoRecuperacao }` | `200 { resultado: "AUTENTICADO" }` |
| `POST /v1/autenticacao/sair` | `@ApenasSessao` | — | `204`, cookie apagado |
| `POST /v1/autenticacao/email/confirmar` | `@Publica` | `{ token }` | `200 { emailConfirmado: true, cadastroCompleto: bool }` |
| `POST /v1/autenticacao/email/reenviar-confirmacao` | `@ApenasSessao`, 3/h | — | `202` |
| `POST /v1/autenticacao/senha/esqueci` | `@Publica`, limite IP | `{ email, tokenTurnstile }` | `202 { mensagem }` |
| `POST /v1/autenticacao/senha/redefinir` | `@Publica`, limite IP | `{ token, novaSenha }` | `204` |
| `GET /v1/autenticacao/google/inicio?retorno=/caminho` | `@Publica`, limite IP | — | `302` para o Google ou para o app com `erro` |
| `GET /v1/autenticacao/google/retorno?code&state` | `@Publica`, limite IP | — | `302` para o app |
| `GET /v1/sessao` | `@ApenasSessao` | — | `200 SessaoAtual` |
| `GET /v1/sessoes` | `@ApenasSessao` | — | `200 { itens: SessaoResumo[] }` |
| `DELETE /v1/sessoes/{id}` | `@ApenasSessao` | — | `204` |
| `POST /v1/sessoes/encerrar-outras` | `@ApenasSessao` | — | `204` |
| `POST /v1/conta/completar-cadastro` | `@ApenasSessao` | `{ documento }` | `200 SessaoAtual` |
| `POST /v1/conta/dois-fatores/configuracao` | `@ApenasSessao` | — | `200 { segredoBase32, otpauthUri }` |
| `POST /v1/conta/dois-fatores/ativar` | `@ApenasSessao` | `{ codigo }` | `200 { codigosRecuperacao: string[10] }` |
| `POST /v1/conta/dois-fatores/desativar` | `@ApenasSessao` | `{ codigo }` ou `{ codigoRecuperacao }` | `204` |
| `POST /v1/conta/dois-fatores/codigos-recuperacao` | `@ApenasSessao` | `{ codigo }` | `200 { codigosRecuperacao: string[10] }` |

`SessaoAtual` (contrato OpenAPI `SessaoAtual`):

```json
{
  "usuario": {
    "id": "0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61",
    "nome": "Maria Souza",
    "email": "maria@exemplo.com.br",
    "emailConfirmado": true,
    "cadastroCompleto": true,
    "doisFatoresAtivo": false,
    "perfilPlataforma": null,
    "temSenha": true,
    "googleVinculado": false
  },
  "organizacoes": [
    { "id": "0193a3f2-8000-7000-8000-000000000001", "nome": "Maria Souza", "perfil": "ADMIN", "status": "ATIVA" }
  ],
  "organizacaoAtiva": { "id": "0193a3f2-8000-7000-8000-000000000001", "nome": "Maria Souza", "perfil": "ADMIN" },
  "sessao": { "id": "0193a3f2-9000-7000-8000-000000000002", "expiraEm": "2026-12-10T03:00:00.000Z" }
}
```

A spec 003 acrescenta `organizacaoAtiva.permissoes: string[]` (mudança compatível).

`SessaoResumo`: `{ id, criadaEm, ultimoUsoEm, expiraEm, ip, agenteUsuario, atual }`.

Regras de validação (Zod, `z.strictObject`): `nome` 2 a 120 caracteres após trim;
`email` `z.email()` até 254; `senha` e `novaSenha` 12 a 128; `documento` 11 a 18
caracteres com dígitos, `.`, `-` e `/`; `tokenTurnstile` até 2048; `codigo` exatamente 6
dígitos; `codigoRecuperacao` no formato `XXXXX-XXXXX` (base32, sem diferenciar
maiúsculas); `token` 43 caracteres base64url; `retorno` caminho relativo até 200.

Retornos do Google para o app (todos `302`):

| Situação | Destino |
|---|---|
| Sessão criada, cadastro completo | `APP_URL` + `retorno` (padrão `/`) |
| Sessão criada, falta documento | `APP_URL/completar-cadastro` |
| 2FA exigida | `APP_URL/entrar/segundo-fator` (cookie de desafio) |
| E-mail não verificado | `APP_URL/entrar?erro=GOOGLE_EMAIL_NAO_VERIFICADO` |
| Google desativado | `APP_URL/entrar?erro=GOOGLE_DESATIVADO` |
| Tentativa ausente, vencida ou falha na troca | `APP_URL/entrar?erro=GOOGLE_FALHOU` |
| Usuário bloqueado | `APP_URL/entrar?erro=USUARIO_BLOQUEADO` |

Links nos e-mails (rotas que o app precisa ter): `APP_URL/confirmar-email?token=...`,
`APP_URL/redefinir-senha?token=...`.

Catálogo de erros (`IDENTIDADE_*`):

| `codigo` | HTTP | Quando |
|---|---|---|
| `IDENTIDADE_NAO_AUTENTICADO` | 401 | sem sessão válida |
| `IDENTIDADE_CREDENCIAIS_INVALIDAS` | 401 | e-mail ou senha errados |
| `IDENTIDADE_LOGIN_BLOQUEADO_TEMPORARIAMENTE` | 429 | 10 falhas da conta em 15 min |
| `IDENTIDADE_USUARIO_BLOQUEADO` | 403 | usuário bloqueado |
| `IDENTIDADE_ROBO_NAO_CONFIRMADO` | 403 | Turnstile ausente, recusado ou indisponível |
| `IDENTIDADE_EMAIL_JA_CADASTRADO` | 409 | cadastro com e-mail existente |
| `IDENTIDADE_TOKEN_INVALIDO` | 400 | token de confirmação ou redefinição inválido |
| `IDENTIDADE_EMAIL_JA_CONFIRMADO` | 409 | reenvio com e-mail já confirmado |
| `IDENTIDADE_EMAIL_NAO_CONFIRMADO` | 403 | `@ExigeContaVerificada` |
| `IDENTIDADE_CADASTRO_INCOMPLETO` | 403 | `@ExigeContaVerificada` sem documento |
| `IDENTIDADE_CADASTRO_JA_COMPLETO` | 409 | completar cadastro de novo |
| `IDENTIDADE_DESAFIO_INVALIDO` | 401 | desafio de 2FA ausente, vencido ou esgotado |
| `IDENTIDADE_CODIGO_2FA_INVALIDO` | 401 | TOTP ou código de recuperação errado ou reusado |
| `IDENTIDADE_SEGUNDO_FATOR_JA_ATIVO` | 409 | configurar/ativar com 2FA ativa |
| `IDENTIDADE_SEGUNDO_FATOR_INATIVO` | 409 | desativar/gerar códigos sem 2FA |
| `IDENTIDADE_SEGUNDO_FATOR_SEM_CONFIGURACAO` | 409 | ativar sem configuração pendente |
| `IDENTIDADE_SESSAO_NAO_ENCONTRADA` | 404 | encerrar sessão que não é do usuário |
| `IDENTIDADE_LIMITE_REENVIO` | 429 | reenvio acima de 3/h |

Erros de validação de campo usam o código geral de validação da fundação (HTTP 400 com
`erros: [{ campo, mensagem }]`, DP-23); o documento inválido aparece como
`{ "campo": "documento", "mensagem": "Confira o CPF ou CNPJ: os dígitos não batem." }`.

### Modelo de dados

`prisma/schema/identidade.prisma`:

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `usuarios` | `id` uuid, `nome`, `email`, `senha_hash` null, `documento_tipo` (`CPF`/`CNPJ`) null, `documento_numero` null, `email_confirmado_em` null, `status` (`ATIVO`/`BLOQUEADO`), `perfil_plataforma` null, `ultimo_login_em` null, `criado_em`, `atualizado_em` | `unique(email)`, índice `perfil_plataforma` |
| `identidades_externas` | `id`, `usuario_id` FK, `provedor` (`GOOGLE`), `sujeito`, `email_no_vinculo`, `criado_em` | `unique(provedor, sujeito)`, `unique(usuario_id, provedor)` |
| `fatores_dois_fatores` | `id`, `usuario_id` FK, `segredo_cifrado` jsonb (formato do `Cifrador`), `ativado_em` null, `ultimo_passo_usado` bigint null, `atualizado_em` | `unique(usuario_id)` |
| `codigos_recuperacao` | `id`, `usuario_id` FK, `hash`, `usado_em` null, `criado_em` | índice `(usuario_id, usado_em)` |
| `tokens_verificacao` | `id`, `usuario_id` FK, `tipo` (`CONFIRMACAO_EMAIL`/`REDEFINICAO_SENHA`), `hash`, `expira_em`, `usado_em` null, `criado_em` | `unique(hash)`, índice `(usuario_id, tipo)` |

Enums: `StatusUsuario`, `PerfilPlataforma`, `TipoDocumento`, `ProvedorIdentidade`,
`TipoTokenVerificacao`.

`prisma/schema/organizacoes.prisma` (núcleo; a 003 acrescenta as demais tabelas):

| Tabela | Colunas principais | Restrições e índices |
|---|---|---|
| `organizacoes` | `id`, `nome`, `documento_tipo`, `documento_numero`, `email_contato`, `telefone` null, `status` (`ATIVA`/`BLOQUEADA`), `criada_por_usuario_id` FK, `criado_em`, `atualizado_em` | índice `criada_por_usuario_id` |
| `membros` | `id`, `organizacao_id` FK, `usuario_id` FK, `perfil` (`ADMIN`/`OPERADOR`/`FINANCEIRO`), `status` (`ATIVO`/`DESATIVADO`), `ultimo_acesso_em` null, `criado_em`, `atualizado_em` | `unique(organizacao_id, usuario_id)`, índice `(usuario_id, status)` |

Redis (todas com TTL): `sessao:<sha256>` (JSON da `Sessao`), `usuario:<id>:sessoes`
(SET de hashes), `login:desafio:<sha256>` (300 s), `oauth:google:<id>` (600 s),
`limite:login-conta:<sha256(email)>` (janela de 15 min), `limite:reenvio-confirmacao:<id>`
(3 600 s). Valores lidos do Redis são validados com Zod.

Migração: a spec gera a sua migração no banco local
(`pnpm prisma migrate dev --name identidade_acesso`); a consolidação numa única migração
inicial antes do primeiro deploy (DP-17) é tarefa de release, fora desta spec.

### Integrações externas

- **Cloudflare Turnstile** (guia `cloudflare-turnstile.md`): `POST` ao Siteverify com
  `secret`, `response`, `remoteip` e `idempotency_key` (UUID por validação), tempo limite
  de 5 s, até 3 tentativas só para `internal-error` e falha de rede, falha fechada.
  Confere `success`, `action` e `hostname`. Local: secret de teste oficial
  `1x0000000000000000000000000000000AA` e `TURNSTILE_VERIFICAR_HOSTNAME=false`. Produção:
  a configuração recusa subir com secret de teste (prefixos `1x`, `2x`, `3x` seguidos de
  zeros) ou com a checagem de hostname desligada. Testes automatizados apontam
  `TURNSTILE_SITEVERIFY_URL` para um servidor HTTP falso local.
- **Google OIDC** (guia `google-oauth.md`): `openid-client` 6.9.1 fixada, descoberta em
  `GOOGLE_OAUTH_EMISSOR_URL` (padrão `https://accounts.google.com`), escopos
  `openid email profile`, `prompt=select_account`, PKCE `S256`,
  `enableNonRepudiationChecks`, `email_verified` aceito como `true` ou `"true"`. Sem
  `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` e `GOOGLE_OAUTH_REDIRECT_URI`, o
  recurso fica desativado. Nenhum teste chama o Google: integração usa um servidor OIDC
  falso local (descoberta, JWKS e token) feito com `node:http` e `node:crypto`.
- **E-mail**: porta `EnviadorEmail` da fundação (Mailpit em `localhost:1125` no local,
  SES em produção). Esta spec só cria os modelos e a fila.

### Configuração (novas variáveis; nomes, sem valores reais)

`SESSAO_DURACAO_SEGUNDOS` (604800), `SESSAO_INATIVIDADE_SEGUNDOS` (86400),
`SENHA_ARGON2_MEMORIA_KIB` (19456), `SENHA_ARGON2_ITERACOES` (2),
`SENHA_ARGON2_PARALELISMO` (1), `CONFIRMACAO_EMAIL_VALIDADE_SEGUNDOS` (86400),
`REDEFINICAO_SENHA_VALIDADE_SEGUNDOS` (1800),
`LOGIN_FALHAS_MAXIMAS_POR_CONTA` (10), `LOGIN_JANELA_FALHAS_SEGUNDOS` (900),
`LOGIN_BLOQUEIO_SEGUNDOS` (900), `REENVIO_CONFIRMACAO_POR_HORA` (3),
`TURNSTILE_SECRET_KEY`, `TURNSTILE_SITEVERIFY_URL`, `TURNSTILE_HOSTNAMES_PERMITIDOS`,
`TURNSTILE_VERIFICAR_HOSTNAME`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`,
`GOOGLE_OAUTH_REDIRECT_URI`, `GOOGLE_OAUTH_EMISSOR_URL`, `DOIS_FATORES_EMISSOR`
("WabazSMS"). `APP_URL`, `NODE_ENV` e `LIMITE_AUTENTICACAO_POR_MINUTO` (10) vêm da fundação. Todas entram no esquema Zod e no
arquivo de exemplo de ambiente.

### Comando de perfil de plataforma

`pnpm admin:definir-perfil -- --email <email> --perfil SUPER_ADMIN|SUPORTE|NENHUM`:
contexto de aplicação Nest sem HTTP (`NestFactory.createApplicationContext`), argumentos
lidos com `node:util` `parseArgs` e validados com Zod, chama
`DefinirPerfilPlataformaCasoDeUso` (auditoria com autor `COMANDO`), encerra as sessões do
usuário e termina com código 0. O primeiro Super Admin é criado assim: a pessoa se
cadastra pelo app e o Gabriel roda o comando no container.

### Seed local (extensão do seed da fundação)

Cria, só fora de produção e com banco local (regra do `pnpm seed:local` da 001): Super Admin, Suporte, Admin, Operador e Financeiro, todos
com e-mail confirmado e documento válido de teste; a organização "Organização Exemplo"
(Admin como `ADMIN`, Operador como `OPERADOR`, Financeiro como `FINANCEIRO`); a
organização inicial de cada usuário (RF-ORG-01); 2FA ativa com segredo fixo de teste para
o Super Admin, o Suporte e o Admin, para os testes de ponta a ponta poderem gerar o TOTP.
E-mails, senhas e segredos TOTP de teste ficam só no arquivo de seed e no `README` local
da API. O saldo do Admin é acrescentado pela spec 004. O seed é idempotente (upsert por
e-mail).

## Dependências

- Spec 001 (fundação): todos os componentes listados no Contexto.
- Bibliotecas novas (versões fixadas na execução, sem `latest`): `openid-client` 6.9.1
  (guia `google-oauth.md`); argon2id conforme ADR-005. TOTP e base32 sem biblioteca
  (ADR-006).
- Spec 003 completa o módulo `organizacoes` e troca `@ApenasSessao()` por
  `@ExigePermissao()` onde couber.

## Decisões técnicas (ADRs)

### ADR-001 — Sessão opaca no Redis com hash do token (atende: RF12, RF19 a RF23)
- **Contexto:** ADR-004 do PRD manda sessão no servidor; RF-AUT-12 exige derrubar na hora.
- **Decisão:** cookie `wabazsms_sessao` com 32 bytes aleatórios; Redis guarda só o SHA-256
  como chave, com TTL deslizante de 24 h limitado a 7 dias; SET por usuário para derrubar
  todas; sessão nova a cada login e ao ativar 2FA.
- **Motivo:** vazamento do Redis não entrega sessões válidas; derrubar é apagar chaves.
  Descartados: JWT (não derruba), `express-session` + `connect-redis` (exige node-redis e
  impõe formato próprio; guia `redis.md`).
- **Consequências:** uma leitura no Redis e uma no banco por requisição autenticada.

### ADR-002 — Núcleo de organizações nasce nesta spec (atende: RF08, RF24, RF25)
- **Contexto:** a sessão precisa da organização ativa e o RF-ORG-01 acontece na
  confirmação do cadastro, mas a 003 é a spec de organizações.
- **Decisão:** esta spec cria as tabelas `organizacoes` e `membros` e os casos de uso
  mínimos (criar organização inicial, listar organizações do usuário) no módulo
  `organizacoes`; a 003 acrescenta o resto.
- **Motivo:** a 002 fica executável e testável sozinha, sem adaptador provisório.
  Descartado: deixar a porta sem implementação até a 003 (a aplicação não subiria).
- **Consequências:** a 003 parte de um módulo existente; dependência mútua entre
  `IdentidadeModulo` e `OrganizacoesModulo` resolvida com `forwardRef`.

### ADR-003 — Organização inicial quando a conta fica completa (atende: RF08, RF31)
- **Contexto:** RF-ORG-01 cria a organização na confirmação; DP-21 diz que a conta do
  Google já nasce confirmada, mas sem documento.
- **Decisão:** a organização inicial é criada quando e-mail confirmado e documento
  coexistem pela primeira vez (confirmação para quem usou e-mail e senha; completar
  cadastro para quem veio do Google), com nome, documento e e-mail do usuário. Contas
  criadas por convite também recebem a organização inicial (regra literal do RF-ORG-01).
- **Motivo:** a organização precisa de documento (RF-ORG-06). Descartados: organização
  sem documento; não criar organização para convidados (contraria o RF-ORG-01).
- **Consequências:** o usuário do Google fica sem organização até completar o cadastro.

### ADR-004 — Desafio de 2FA em cookie próprio (atende: RF13 a RF15, RF30)
- **Contexto:** o segundo fator vale para login com senha e com Google; o retorno do
  Google é um redirecionamento, sem corpo JSON.
- **Decisão:** desafio no Redis (300 s, 5 erros) referenciado pelo cookie `HttpOnly`
  `wabazsms_desafio_2fa` (`SameSite=Lax`, `Path=/v1/autenticacao`).
- **Motivo:** mesmo mecanismo para os dois fluxos e nada guardado no navegador além de
  cookie `HttpOnly`. Descartado: token do desafio no corpo da resposta (não funciona no
  retorno do Google e tentaria o app a guardá-lo).
- **Consequências:** o app só precisa da tela `/entrar/segundo-fator`.

### ADR-005 — argon2id com a API nativa do Node (atende: RF01, RNF02)
- **Contexto:** RNF-04 exige argon2id; o Node 26 traz `crypto.argon2`.
- **Decisão:** usar `crypto.argon2` do `node:crypto` com hash no formato PHC
  (`$argon2id$v=19$m=...,t=...,p=...$sal$hash`, sal de 16 bytes, hash de 32 bytes). Se a
  documentação do Node 26 marcar a API como experimental, usar `@node-rs/argon2` com
  versão fixada, atrás da mesma porta `HasherSenhaPorta`.
- **Motivo:** sem dependência nativa de terceiros quando o runtime oferece. A porta isola
  a troca.
- **Consequências:** `precisaRehash` compara os parâmetros do PHC com a configuração.

### ADR-006 — TOTP e base32 implementados no projeto (atende: RF32 a RF35)
- **Contexto:** TOTP (RFC 6238) e base32 (RFC 4648) são algoritmos curtos e estáveis.
- **Decisão:** implementação própria no domínio, testada com os vetores oficiais da
  RFC 6238 (SHA-1) e da RFC 4648; a URI `otpauth://totp/WabazSMS:<email>?secret=...&issuer=WabazSMS&algorithm=SHA1&digits=6&period=30`
  é montada pela API e o QR Code é desenhado pelo app.
- **Motivo:** evita dependência para ~60 linhas de código verificável por vetores
  oficiais. Descartado: `otplib` (dependência a mais, superfície maior).
- **Consequências:** os testes com vetores da RFC são obrigatórios.

### ADR-007 — Cadastro informa e-mail já cadastrado (atende: RF05)
- **Contexto:** responder genericamente evita enumeração, mas exige e-mail extra e piora
  a experiência.
- **Decisão:** responder `IDENTIDADE_EMAIL_JA_CADASTRADO` (409); o login e a redefinição
  continuam genéricos.
- **Motivo:** Turnstile e 10 req/min por IP tornam a enumeração cara. Descartado: fluxo
  "verifique seu e-mail" para todo cadastro.
- **Consequências:** risco residual registrado em Riscos.

### ADR-008 — Redefinir senha encerra todas as sessões e avisa por e-mail (atende: RF37)
- **Contexto:** o PRD não diz; o ASVS 2 recomenda.
- **Decisão:** encerrar todas as sessões e enviar o e-mail "senha alterada".
- **Motivo:** quem roubou a sessão perde o acesso e o titular é avisado. Descartado: manter
  as sessões abertas.
- **Consequências:** um modelo de e-mail a mais (`SENHA_ALTERADA`).

### ADR-009 — Limite por conta além do limite por IP (atende: RF17, RNF04)
- **Contexto:** RNF-06 pede limite por IP e por usuário no login; DP-22 fixa 10/min por IP.
- **Decisão:** 10 falhas por conta em 15 min bloqueiam o login daquela conta por 15 min
  (contador no Redis pela chave do SHA-256 do e-mail).
- **Motivo:** ataque distribuído por vários IPs contra uma conta. Descartado: bloqueio
  permanente (vira negação de serviço contra a vítima).
- **Consequências:** o titular espera 15 min ou redefine a senha.

### ADR-010 — Promover Super Admin por comando, não por rota (atende: RF38, RF39)
- **Contexto:** precisa existir o primeiro Super Admin sem painel.
- **Decisão:** comando `pnpm admin:definir-perfil` que só promove conta já existente.
- **Motivo:** nada de senha em linha de comando nem rota de bootstrap exposta.
  Descartado: criar o usuário pelo comando com senha (vazaria no histórico do shell).
- **Consequências:** o Gabriel precisa de acesso ao container em produção.

### ADR-011 — E-mails por fila com link cifrado no job (atende: RF01, RF33, RF36, RF37)
- **Contexto:** e-mail não pode se perder (skill `filas-tarefas`), mas `job.data` fica em
  texto no Redis (skill `tecnologias/bullmq`).
- **Decisão:** fila `notificacoes-email`, um processador no módulo `notificacoes`; o link
  com token vai cifrado (AES-256-GCM da fundação) em `parametrosSensiveis`.
- **Motivo:** sobrevive a reinício e não deixa token legível no Redis. Descartado: envio
  síncrono na requisição (perde o e-mail se o SMTP falhar).
- **Consequências:** o processador precisa do `Cifrador`.

### ADRs da execução (03/12/2026)

Decididas durante a implementação, sem consulta ao Gabriel (ordem do briefing). Onde o
código da fundação divergiu do texto acima, o código venceu e o ajuste está aqui.

### ADR-012 — Guarda de sessão com falha fechada e Bearer recusado até a 009 (atende: RF11, RF23)
- **Contexto:** RF23 exige 403 em rota sem decorator; a chave de API só chega na spec 009.
- **Decisão:** os decorators `@Publica()`, `@ApenasSessao()` e `@ExigeContaVerificada()`
  ficam em `compartilhado/apresentacao/acesso` (qualquer módulo marca rotas sem importar
  `identidade`); a `SessaoGuarda` (APP_GUARD do módulo `identidade`) responde 403
  `ACESSO_ROTA_SEM_POLITICA` e registra log `error` para rota sem política, e 401 para
  `Authorization: Bearer` até a 009. A validação da sessão fica no caso de uso novo
  `ValidarSessaoCasoDeUso` (vigência, deslizamento do TTL, usuário ativo), exportado para a 003.
- **Motivo:** esquecer o decorator não abre rota; a apresentação de outros módulos não
  depende da identidade. Descartado: rota sem decorator tratada como `@ApenasSessao()`.
- **Consequências:** `@Publica()` foi acrescentado à saúde da fundação.

### ADR-013 — Turnstile: ações, chave de teste e token ausente (atende: RF06, RF36)
- **Contexto:** as secret keys de teste da Cloudflare não devolvem `action`; o esquema de
  entrada precisa aceitar a requisição sem token para responder o erro do contrato.
- **Decisão:** ações `cadastro`, `login` e `redefinicao` (esqueci a senha); a conferência de
  `action` é pulada só quando a resposta traz `metadata.result_with_testing_key: true`;
  `tokenTurnstile` é opcional no formato e o ausente vira 403
  `IDENTIDADE_ROBO_NAO_CONFIRMADO` sem chamar o Siteverify; até 3 tentativas de 5 s, só
  para falha de rede e `internal-error`, com o mesmo `idempotency_key`.
- **Motivo:** o ambiente local funciona com a chave de teste e produção continua exigindo a
  ação certa (a chave de teste é recusada em produção pelo esquema de ambiente).
- **Consequências:** o teste de integração usa um Siteverify falso com tempo limite de 300 ms
  no lugar dos 5 s, para não alongar a suíte.

### ADR-014 — Sessões, desafio e e-mails: detalhes de contrato (atende: RF10, RF13, RF14, RF22, RF33)
- **Decisão:** (1) ativar a 2FA cria sessão nova (verificada) e encerra todas as outras,
  inclusive a anterior do próprio navegador; (2) o índice dos desafios do usuário é o SET
  `usuario:<id>:desafios`, para o RF22 apagar desafio pendente; (3) a resposta de
  `POST /v1/autenticacao/segundo-fator` ganha `retorno` (`string | null`), o destino guardado
  no início do login com Google; (4) `POST /v1/autenticacao/email/confirmar` também tem o
  limite por IP de autenticação; (5) o limite de reenvio usa o `LimitadorRequisicoes` da
  fundação com a chave `reenvio-confirmacao:<usuarioId>` e janela de 1 h; (6) o `jobId` do
  e-mail é `email-<modelo>-<idAssunto>` (sem repetição do mesmo envio); (7) esta spec não
  atualiza `membros.ultimo_acesso_em` (fica para a troca de organização da 003): a escolha
  da organização ativa só lê o campo.
- **Motivo:** contrato completo para o app e nada pendurado no Redis depois de encerrar
  sessões.

### ADR-015 — Dados e auditoria: segredo em `text` e ator SISTEMA no comando (atende: RF32, RF38)
- **Decisão:** `fatores_dois_fatores.segredo_cifrado` é `text` (o `Cifrador` da fundação já
  devolve texto `v<versao>.<iv>.<tag>.<dados>`), não `jsonb`; a auditoria do comando
  `admin:definir-perfil` usa ator `SISTEMA` com `dados.origem = "COMANDO"`, e a criação da
  organização inicial grava `organizacao.criada` com `dados.origem = "CADASTRO"`.
- **Motivo:** formato único de dado cifrado no projeto; o comando não tem usuário logado.

### ADR-016 — Módulo `organizacoes` sem `forwardRef` (ajusta ADR-002) (atende: RF08, RF24)
- **Contexto:** a ADR-002 previa dependência mútua entre os módulos.
- **Decisão:** nesta spec só `identidade` depende de `organizacoes`: o adaptador
  `OrganizacoesAdaptador` (em `identidade/infraestrutura`) implementa as portas
  `ORGANIZACAO_INICIAL` e `ORGANIZACOES_DO_USUARIO` chamando os casos de uso exportados por
  `organizacoes`. O `forwardRef` fica para a 003, se ela precisar da identidade.
- **Motivo:** o código não tinha dependência circular; `forwardRef` sem necessidade só
  esconde a ordem real dos módulos.

### ADR-017 — Seed e comando de perfil (atende: RF38, RF39, Seed local)
- **Decisão:** (1) o seed cria a organização inicial de cada usuário pelo caso de uso real e
  grava a "Organização Exemplo" e as participações dela direto pelo Prisma (`upsert`),
  porque convite e gestão de membros são da 003; (2) `pnpm admin:definir-perfil` roda
  `node dist/scripts/definir-perfil.js` sem `pnpm build` (o container de produção não tem as
  dependências de desenvolvimento); localmente, `pnpm build` antes; (3) a lógica do comando
  fica em `src/scripts/definir-perfil.comando.ts` e devolve o código de saída, para o teste
  de integração chamá-la no mesmo processo.
- **Motivo:** o seed fica idempotente sem antecipar a 003; o comando funciona no container.

### ADR-018 — Testes: providers trocados e captura de log (atende: critérios de aceitação, RNF03, RNF06)
- **Contexto:** a configuração é lida na importação dos módulos, então trocar variável de
  ambiente por teste não funciona.
- **Decisão:** `criarAplicacao(controladores, substituicoes)` troca providers: o
  `VERIFICADOR_ROBO` real apontado para um Siteverify falso, o `PROVEDOR_OIDC` real apontado
  para um servidor OIDC falso (`node:http` + `node:crypto`), `ENVIADOR_EMAIL` falso (a fila
  BullMQ roda de verdade), `ORGANIZACAO_INICIAL` que lança sob comando (rollback do RF08) e
  os parâmetros do Pino (`PARAMS_PROVIDER_TOKEN`) com destino em memória, para conferir que
  nenhuma linha tem senha, token, cookie, segredo TOTP ou documento. Documento, senha, TOTP e
  base32 têm limite de cobertura de 100% no `jest.config.js`.
- **Motivo:** testes sem rede externa e sem chave real, cobrindo os adaptadores de verdade.

### ADR-019 — CSRF de login coberto por SameSite e Turnstile (atende: RF12)
- **Contexto:** a guarda de `Origin` da fundação só age quando há cookie de sessão.
- **Decisão:** manter assim: cadastro e login sem cookie não passam pela guarda; o CSRF de
  login fica coberto pelo corpo JSON (pré-voo de CORS), pelo `SameSite=Lax` e pelo
  Turnstile, que um site de terceiros não consegue resolver no domínio do app.
- **Motivo:** não muda o contrato da fundação. Descartado: exigir `Origin` em toda rota
  pública (quebraria clientes sem navegador e não acrescenta proteção relevante).

## Riscos e trade-offs

- Enumeração de e-mail no cadastro (ADR-007) → Turnstile, limite por IP, log `warn`.
- Turnstile fora do ar bloqueia cadastro e login (falha fechada) → mensagem amigável e
  tentativas com `idempotency_key`; monitorar o log `turnstile_indisponivel`.
- `iss` do Google sem `https://` (guia, armadilhas) → teste manual no primeiro uso em
  homologação; o teste automatizado cobre o formato da descoberta.
- Leitura do usuário no banco em toda requisição → consulta por chave primária; medir no
  RNF01.
- Senha sem checagem de vazamento → fora do escopo; revisar antes do lançamento.

## Critérios de aceitação

Unitários (Jest, portas falsas) e de integração (Testcontainers com PostgreSQL e Redis,
servidores HTTP falsos para Turnstile e Google, `EnviadorEmail` falso).

- [ ] (RF01) QUANDO o cadastro válido for enviado, o sistema DEVE responder `201`, gravar
  `senha_hash` no formato `$argon2id$`, enviar o cookie `wabazsms_sessao` com `HttpOnly`
  e `SameSite=Lax` e enfileirar um job `CONFIRMACAO_EMAIL` cujo `job.data` não contém o
  token em texto. (integração)
- [ ] (RF02, RF03) O sistema DEVE aceitar `529.982.247-25` e `11.444.777/0001-61`,
  guardar só os dígitos e recusar `529.982.247-24`, `11111111111` e `123` com HTTP 400 e
  `erros[0].campo = "documento"`. (unitário do `Documento` + integração)
- [ ] (RF04) SE a senha tiver 11 caracteres ou for igual ao e-mail, ENTÃO o sistema DEVE
  responder 400 com `campo = "senha"`. (unitário)
- [ ] (RF05) SE o e-mail `Maria@Exemplo.com` for cadastrado e depois `maria@exemplo.com`,
  ENTÃO o segundo DEVE receber 409 `IDENTIDADE_EMAIL_JA_CADASTRADO`. (integração)
- [ ] (RF06) SE o servidor falso do Siteverify responder `success: false`, `action`
  diferente ou ficar sem resposta por 5 s, ENTÃO o sistema DEVE responder 403
  `IDENTIDADE_ROBO_NAO_CONFIRMADO` e nenhum usuário DEVE ser criado. (integração)
- [ ] (RF07, RF08) QUANDO o token de confirmação válido for enviado, o sistema DEVE marcar
  `email_confirmado_em` e criar exatamente uma organização com um membro `ADMIN` ativo, na
  mesma transação; reenviar o mesmo token DEVE responder 400 `IDENTIDADE_TOKEN_INVALIDO`
  sem criar segunda organização. (integração)
- [ ] (RF08) SE a criação da organização falhar, ENTÃO o e-mail NÃO DEVE ficar confirmado
  (rollback). (integração com porta que lança)
- [ ] (RF09) SE o token tiver 24 h e 1 s, ENTÃO o sistema DEVE responder 400 com a mesma
  mensagem de token desconhecido. (unitário com relógio falso)
- [ ] (RF10) QUANDO o reenvio for pedido 4 vezes na mesma hora, o quarto DEVE receber 429
  `IDENTIDADE_LIMITE_REENVIO` e o token anterior DEVE deixar de valer a cada reenvio.
  (integração)
- [ ] (RF11) ENQUANTO o e-mail não estiver confirmado, uma rota de teste marcada com
  `@ExigeContaVerificada()` DEVE responder 403 `IDENTIDADE_EMAIL_NAO_CONFIRMADO`; com
  e-mail confirmado e sem documento, 403 `IDENTIDADE_CADASTRO_INCOMPLETO`. (integração)
- [ ] (RF12) QUANDO o login válido sem 2FA for enviado, o sistema DEVE criar
  `sessao:<sha256>` no Redis com TTL ≤ 86 400 s, adicionar o hash a
  `usuario:<id>:sessoes` e responder `AUTENTICADO`. (integração)
- [ ] (RF13, RF14) QUANDO o login de conta com 2FA for enviado, o sistema DEVE responder
  `SEGUNDO_FATOR_EXIGIDO` sem cookie de sessão; QUANDO o TOTP correto for enviado, DEVE
  criar a sessão com `segundoFatorVerificado = true`; QUANDO um código de recuperação for
  usado, ele NÃO DEVE funcionar uma segunda vez. (integração)
- [ ] (RF15) SE 5 códigos errados forem enviados ao mesmo desafio, ENTÃO o sexto, mesmo
  correto, DEVE receber 401 `IDENTIDADE_DESAFIO_INVALIDO`. (integração)
- [ ] (RF16) O login com e-mail inexistente e o login com senha errada DEVEM devolver o
  mesmo corpo (exceto `rastreio`) e o caso de e-mail inexistente DEVE executar a
  verificação de hash de referência. (unitário com `HasherSenhaPorta` espionada)
- [ ] (RF17) SE a mesma conta errar a senha 10 vezes, ENTÃO a 11ª tentativa, mesmo com a
  senha certa, DEVE receber 429 `IDENTIDADE_LOGIN_BLOQUEADO_TEMPORARIAMENTE` até passarem
  15 min. (integração)
- [ ] (RF18) SE o usuário estiver `BLOQUEADO`, ENTÃO o login com a senha certa DEVE
  receber 403 `IDENTIDADE_USUARIO_BLOQUEADO`. (integração)
- [ ] (RF19) SE a sessão ficar 24 h sem uso, ou passar de 7 dias desde a criação mesmo com
  uso, ENTÃO a próxima requisição DEVE receber 401 `IDENTIDADE_NAO_AUTENTICADO`.
  (unitário de `Sessao.estaVigente` com relógio falso)
- [ ] (RF20, RF21) QUANDO o usuário com 3 sessões chamar `GET /v1/sessoes`, o sistema
  DEVE listar 3 itens com exatamente um `atual: true`; QUANDO chamar
  `POST /v1/sessoes/encerrar-outras`, as outras 2 DEVEM receber 401 na requisição
  seguinte; `DELETE /v1/sessoes/{id}` de sessão de outro usuário DEVE responder 404.
  (integração)
- [ ] (RF22) QUANDO `EncerrarSessoesDoUsuarioCasoDeUso` for executado, todas as sessões e
  o desafio pendente do usuário DEVEM sumir do Redis. (integração)
- [ ] (RF23) SE uma rota sem `@Publica()` for chamada sem cookie, ENTÃO o sistema DEVE
  responder 401; SE uma rota de teste não tiver nenhum decorator de acesso, ENTÃO o
  sistema DEVE responder 403 mesmo com sessão válida. (integração)
- [ ] (RF24, RF25) QUANDO o usuário com duas organizações chamar `GET /v1/sessao` sem
  organização ativa na sessão, o sistema DEVE devolver o contrato `SessaoAtual` com a
  organização de `ultimo_acesso_em` mais recente como ativa e gravá-la na sessão.
  (integração)
- [ ] (RF26, RF28) QUANDO o fluxo Google rodar contra o servidor OIDC falso, o sistema
  DEVE redirecionar com `code_challenge_method=S256`, `state` e `nonce`; no retorno, DEVE
  criar conta nova com `email_confirmado_em` preenchido e sem documento, vincular por
  `sub` e redirecionar para `/completar-cadastro`. (integração)
- [ ] (RF28) QUANDO o `sub` já estiver vinculado, o login DEVE entrar na conta vinculada
  mesmo que o e-mail do Google tenha mudado. QUANDO não houver vínculo e o e-mail
  verificado existir, o sistema DEVE criar o vínculo e registrar auditoria
  `usuario.google_vinculado`. (unitário)
- [ ] (RF28) SE o `id_token` vier com assinatura inválida, `nonce` diferente ou a
  tentativa já tiver sido usada, ENTÃO o sistema DEVE redirecionar para
  `/entrar?erro=GOOGLE_FALHOU` sem criar sessão. (integração)
- [ ] (RF29) SE `email_verified` for `false` (ou `"false"`) sem vínculo, ENTÃO o sistema
  DEVE redirecionar com `erro=GOOGLE_EMAIL_NAO_VERIFICADO` e não criar conta nem vínculo.
  (unitário)
- [ ] (RF27) ENQUANTO `GOOGLE_OAUTH_CLIENT_ID` estiver vazio, `GET /v1/autenticacao/opcoes`
  DEVE devolver `googleHabilitado: false` e o início DEVE redirecionar com
  `erro=GOOGLE_DESATIVADO`. (integração)
- [ ] (RF31) QUANDO o usuário do Google enviar documento válido em
  `/v1/conta/completar-cadastro`, o sistema DEVE criar a organização inicial e
  `GET /v1/sessao` DEVE mostrar `cadastroCompleto: true` e a organização ativa. (integração)
- [ ] (RF32, RF33) QUANDO a 2FA for configurada e ativada com o TOTP do segredo
  devolvido, o sistema DEVE devolver 10 códigos distintos no formato `XXXXX-XXXXX`,
  guardar só hashes, encerrar as outras sessões, enfileirar `DOIS_FATORES_ALTERADO` e
  registrar `usuario.dois_fatores_ativado`. (integração)
- [ ] (RF34) QUANDO a 2FA for desativada com código válido, `doisFatoresAtivo` DEVE ficar
  `false` e o alerta DEVE ser enfileirado; QUANDO novos códigos forem gerados, os antigos
  NÃO DEVEM mais funcionar. (integração)
- [ ] (RF35) O verificador TOTP DEVE aceitar os vetores SHA-1 da RFC 6238 (truncados para
  6 dígitos), aceitar o passo anterior e o seguinte e recusar a reutilização do mesmo
  passo. (unitário)
- [ ] (RF36) QUANDO a redefinição for pedida para e-mail inexistente e existente, as duas
  respostas DEVEM ser `202` com o mesmo corpo e só a existente DEVE enfileirar
  `REDEFINICAO_SENHA`. (integração)
- [ ] (RF37) QUANDO a senha for redefinida com token válido, o login com a senha antiga
  DEVE falhar, todas as sessões anteriores DEVEM receber 401, o token NÃO DEVE funcionar
  de novo e `SENHA_ALTERADA` DEVE ser enfileirado; token com 30 min e 1 s DEVE ser
  recusado. (integração)
- [ ] (RF38, RF39) QUANDO o comando rodar com e-mail existente e `SUPER_ADMIN`, o usuário
  DEVE ficar com `perfil_plataforma = SUPER_ADMIN`, sem sessões, com auditoria; com
  e-mail inexistente, o processo DEVE sair com código 1 sem alterar o banco. (integração)
- [ ] (RNF03, RNF06) Nenhuma linha de log produzida pelos testes de integração desta spec
  DEVE conter a senha de teste, o token do cookie, o segredo TOTP ou o documento de teste.
  (integração com captura do logger)
- [ ] (RNF04) QUANDO o mesmo IP fizer 11 logins em 1 minuto, o 11º DEVE receber 429.
  (integração)

## Plano de implementação

1. Schemas `identidade.prisma` e `organizacoes.prisma` (núcleo), enums e migração local
   `identidade_acesso`; `pnpm prisma validate`.
2. Variáveis novas no esquema Zod e no exemplo de ambiente, com as regras de produção
   (Turnstile de teste recusado, hostname obrigatório).
3. Objetos de valor `Email`, `Senha`, `Documento` e erros `IdentidadeErros`, com testes.
4. `Totp` + base32 + `HmacPorta`, com vetores das RFCs.
5. `HasherSenhaPorta` (argon2id, ADR-005) e `GeradorTokenPorta`.
6. Repositórios Prisma de identidade e repositórios Redis (sessão, desafio, tentativa
   OIDC, contadores), com testes de integração.
7. Núcleo de `organizacoes`: entidades, repositórios, `CriarOrganizacaoInicialCasoDeUso`,
   `ListarOrganizacoesDoUsuarioCasoDeUso`, adaptadores das portas de identidade.
8. Módulo `notificacoes` (parte de e-mail): fila `notificacoes-email`, processador,
   `EmailTransacionalPorta` e os modelos `CONFIRMACAO_EMAIL`, `REDEFINICAO_SENHA`,
   `SENHA_ALTERADA`, `DOIS_FATORES_ALTERADO`.
9. `SessaoGuarda` global, decorators `@Publica`, `@ApenasSessao`, `@ExigeContaVerificada`,
   `@UsuarioAtual` e o tipo `ContextoRequisicao`; regra de falha fechada.
10. Adaptador Turnstile + servidor falso de testes.
11. Casos de uso de cadastro, confirmação, reenvio e completar cadastro + controlador.
12. Casos de uso de login, segundo fator, sair e sessões + controladores.
13. Casos de uso de 2FA + controlador.
14. Redefinição de senha + controlador.
15. Adaptador Google (`openid-client`), servidor OIDC falso e casos de uso do Google.
16. `GET /v1/sessao` e `GET /v1/autenticacao/opcoes`; esquemas com `.meta({ id })` para o
    OpenAPI; `pnpm openapi:exportar`.
17. Comando `admin:definir-perfil`.
18. Extensão do seed local e seção de usuários de teste no `README` local.
19. `pnpm check` e `pnpm test:integration` verdes; propagar ADRs ao `.spec/prd.md`.

## Skills relacionadas

- `.agents/skills/autenticacao-organizacoes/` — regras de cadastro, Google, 2FA, sessão.
- `.agents/skills/seguranca/` — argon2id, cookie, CSRF, limites, segredos, logs.
- `.agents/skills/arquitetura/` — camadas, portas, um caso de uso por classe.
- `.agents/skills/convencoes/` — nomes, sufixos, variáveis de ambiente.
- `.agents/skills/database/` — modelagem, UUID v7, índices.
- `.agents/skills/logs-erros/` — catálogo `IDENTIDADE_*`, Problem Details, redação.
- `.agents/skills/filas-tarefas/` — fila `notificacoes-email`.
- `.agents/skills/tecnologias/nestjs/`, `tecnologias/prisma/`, `tecnologias/redis/`,
  `tecnologias/bullmq/`, `tecnologias/jest/`, `tecnologias/testcontainers/`,
  `tecnologias/pino/`.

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
