# PRD técnico — wabazsms-api

> PRD técnico deste repositório. O produto, o escopo, os requisitos (RF e RNF) e as
> decisões gerais estão no **PRD do produto**: `../wabazsms-docs/prd.md`.
> Aqui fica só o que é próprio da API. Não copie requisitos do PRD do produto:
> referencie pelo identificador (ex.: RF-PED-04).

## Responsabilidade

A API concentra toda regra de negócio, persistência, filas e integrações externas do
WabazSMS. O app e os integradores (API pública) só consomem esta API.

## Requisitos atendidos

Todos os requisitos do PRD do produto, exceto os de interface (cobertos pelo
`wabazsms-app`) e os do site comercial (RF-SITE-*), que ficam no `wabazsms-landing`.

## Módulos

| Módulo | Pasta | Requisitos |
|---|---|---|
| Identidade e acesso | `src/modulos/identidade` | RF-AUT-* |
| Organizações e equipe | `src/modulos/organizacoes` | RF-ORG-* |
| Carteira | `src/modulos/carteira` | RF-CAR-* |
| Pagamentos (Mercado Pago) | `src/modulos/pagamentos` | RF-CAR-02 a RF-CAR-05 |
| Pedidos de número | `src/modulos/pedidos` | RF-PED-* |
| Provedores e roteamento | `src/modulos/provedores` | RF-ROT-* |
| Meta e WABA | `src/modulos/meta` | RF-META-* |
| Landing de verificação | `src/modulos/landings` | RF-LP-* |
| API pública e webhooks | `src/modulos/integracoes` | RF-API-* |
| Administração da plataforma | `src/modulos/administracao` | RF-ADM-* |
| Notificações | `src/modulos/notificacoes` | RF-NOT-* |
| Auditoria | `src/modulos/auditoria` | RF-AUD-01 |
| Compartilhado | `src/compartilhado` | `Dinheiro`, erros base, config, logs, criptografia |

## Entidades principais (proposta inicial)

> Proposta para orientar as specs. O schema definitivo nasce em cada spec, com
> migração Prisma.

`usuarios`, `identidades_externas` (Google), `fatores_2fa`, `organizacoes`,
`membros`, `convites`, `carteiras`, `lancamentos`, `recargas`, `pedidos`,
`tentativas`, `provedores`, `precos_niveis`, `cotacoes`, `bms`, `wabas`,
`numeros_waba`, `ativacoes_waba`, `landings`, `chaves_api`, `webhooks_saida`,
`entregas_webhook`, `notificacoes`, `auditoria`, `chaves_idempotencia`.

## Integrações

| Integração | Uso | Guia |
|---|---|---|
| sms24h | Provedor de números (protocolo sms-activate) | `../wabazsms-docs/guias/integracoes/sms24h.md` |
| SMS-Verification-Number | Provedor de números (protocolo sms-activate) | `../wabazsms-docs/guias/integracoes/sms-verification-number.md` |
| ChipSMS | Provedor de números (REST próprio, webhook assinado) | `../wabazsms-docs/guias/integracoes/chipsms.md` |
| OnlineSim | Provedor de números (API própria, webhook sem assinatura) | `../wabazsms-docs/guias/integracoes/onlinesim.md` |
| Mercado Pago | Recarga Pix (Orders API) | `../wabazsms-docs/guias/integracoes/mercado-pago.md` |
| Meta | Embedded Signup e WhatsApp Cloud API | `../wabazsms-docs/guias/integracoes/meta-whatsapp.md` |
| Google | Login (OIDC) | `../wabazsms-docs/guias/integracoes/google-oauth.md` |
| Amazon SES | E-mail transacional | `../wabazsms-docs/guias/integracoes/amazon-ses.md` |
| MinIO | Imagens das landings | `../wabazsms-docs/guias/integracoes/minio.md` |
| Cloudflare Turnstile | Proteção do cadastro e do login | `../wabazsms-docs/guias/integracoes/cloudflare-turnstile.md` |

## Stack

NestJS, Prisma, PostgreSQL, Redis, BullMQ, Zod, Pino, Jest, Testcontainers, Docker.
Versões exatas são fixadas na spec de fundação, conferidas na documentação oficial.

## Decisões deste repositório

As ADRs do produto (ADR-001 a ADR-017) valem aqui. ADRs novas, específicas da API,
são registradas abaixo pela skill `sdd-exec`.

- **ADR-001.1 — Versões fixadas da stack** (spec 001-fundacao). Decisão: Node >=26.1 <27, pnpm 12.25.1, TypeScript 6.0.3, NestJS 12.6.3, Prisma 7.10.1, Zod 4.6.7, Jest 30.5.2 + @swc/jest, Testcontainers 12.2.2, BullMQ 6.7.10, ioredis 6.1.0, AWS SDK 3.1183.0, versões exatas no package.json. Motivo: DP-18; `latest` traz Prisma 8 RC e TypeScript 7; o `minimumReleaseAge` do pnpm recusa versões com menos de 24 h.
- **ADR-001.2 — CommonJS, Jest com SWC e dois projetos de teste** (spec 001-fundacao). Decisão: Projeto CommonJS; Jest projetos `unitario` e `integracao` (Testcontainers no globalSetup, URLs por arquivo temporário); scripts de teste com `NODE_OPTIONS=--experimental-vm-modules` para o `require(esm)` dos pacotes do Nest 12. Motivo: Receita oficial do NestJS para Jest; tipos checados no `typecheck`.
- **ADR-001.3 — Variáveis em português com padrões locais e trava de produção** (spec 001-fundacao). Decisão: Esquema Zod único; fora de produção há padrão local para tudo; em produção recusa chave mestra de exemplo, SMTP, log legível e adaptador `simulado`, citando só nomes. Motivo: Sobe local sem `.env` e impede produção com configuração de desenvolvimento.
- **ADR-001.4 — Formato de erro** (spec 001-fundacao). Decisão: Problem Details com `type: about:blank`, `title` em português, `codigo` estável, `rastreio` = requestId, validação 400, `REGRA_NEGOCIO` 422, `INDISPONIVEL` 503; no log o código vai em `codigoErro`. Motivo: Contrato API↔app; evita publicar páginas de erro.
- **ADR-001.5 — Idempotência reservar, executar, concluir** (spec 001-fundacao). Decisão: Tabela `chaves_idempotencia` (único organização+chave, 24 h), reserva atômica com trava, resposta guardada, chave liberada em erro, limpeza horária na fila `manutencao`; `rota` = caminho real sem query. Motivo: Não segura transação durante chamadas externas e não reexecuta efeito.
- **ADR-001.6 — Transação reentrante com AsyncLocalStorage** (spec 001-fundacao). Decisão: `TransacaoPrisma` guarda o cliente da transação; aninhadas participam da externa; `aposConfirmar` só roda após commit. Motivo: Casos de uso compõem transações sem passar cliente por parâmetro.
- **ADR-001.7 — Eventos de domínio com @nestjs/event-emitter** (spec 001-fundacao). Decisão: `PUBLICADOR_EVENTOS` publica após o commit; ouvintes com `@OnEvent`. Motivo: Barramento em processo simples; sem fila para eventos internos.
- **ADR-001.8 — Tempo real por Redis pub/sub** (spec 001-fundacao). Decisão: Canal `eventos:organizacao:<id>`, uma conexão assinante por processo, validação Zod da mensagem. Motivo: Entrega entre instâncias, isolada por organização.
- **ADR-001.9 — Limite de requisições em janela fixa no Redis** (spec 001-fundacao). Decisão: `INCR` + `EXPIRE NX`, decorator `@LimitarRequisicoes` e interceptor global; políticas do DP-22. Motivo: Atômico e compartilhado entre instâncias; `@nestjs/throttler` sem storage Redis oficial.
- **ADR-001.10 — CSRF por SameSite=Lax + Origin** (spec 001-fundacao). Decisão: Guarda global: com cookie `wabazsms_sessao`, POST/PUT/PATCH/DELETE exige Origin (ou Referer) igual à APP_URL. Motivo: Recomendação OWASP sem estado no servidor.
- **ADR-001.11 — Cabeçalhos de segurança e CORS** (spec 001-fundacao). Decisão: helmet com CSP `default-src 'none'` na API e CSP própria em `/v1/docs`; HSTS 1 ano; CORS só APP_URL com credenciais; `trust proxy` por `PROXY_CONFIAVEL_SALTOS`. Motivo: RNF de segurança com configuração mínima.
- **ADR-001.12 — AES-256-GCM com versão da chave** (spec 001-fundacao). Decisão: Formato `v<versao>.<iv>.<tag>.<dados>` em base64url, IV aleatório, contexto opcional como AAD. Motivo: Permite rotação de chave.
- **ADR-001.13 — UUID v7 nativo** (spec 001-fundacao). Decisão: `crypto.randomUUIDv7()` atrás da porta `GERADOR_ID`. Motivo: Sem dependência extra; ids ordenáveis.
- **ADR-001.14 — S3 local com SeaweedFS** (spec 001-fundacao). Decisão: `chrislusf/seaweedfs:4.50` (`weed mini`) no compose; adaptador `ArmazenamentoS3` com `forcePathStyle`; bucket criado na subida e pelo seed. Motivo: MinIO comunitário arquivado; RustFS não pôde ser baixado nesta máquina; produção só por variáveis.
- **ADR-001.15 — E-mail por porta** (spec 001-fundacao). Decisão: `EMAIL_ADAPTADOR=smtp` (Mailpit) ou `ses` (SES v2); produção exige `ses`. Motivo: Mesmo código local e em produção, sem chamar a AWS em teste.
- **ADR-001.16 — Auditoria imutável no banco** (spec 001-fundacao). Decisão: Tabela `auditoria`, gatilho `auditoria_imutavel` com a função reutilizável `recusar_alteracao()`, registro na transação corrente, campos sensíveis redigidos. Motivo: RF-AUD-01 garantido pelo banco.
- **ADR-001.17 — Prisma multi-arquivo e CLI em produção** (spec 001-fundacao). Decisão: `prisma/schema/<modulo>.prisma`, cliente gerado em `src/compartilhado/infraestrutura/prisma/gerado` (fora do Git), `prisma` e `dotenv` como dependências de produção para `pnpm banco:migrar`. Motivo: Um arquivo por módulo; migração roda no container.
- **ADR-001.18 — Scripts compilados pelo build** (spec 001-fundacao). Decisão: `openapi:exportar` e `seed:local` compilam e rodam de `dist`; o exportador usa o modo `preview` do Nest (sem conexões); `build` gera o cliente Prisma antes. Motivo: Decorators exigem transpilação; sem ts-node.
- **ADR-001.19 — Fronteiras de camadas no ESLint** (spec 001-fundacao). Decisão: `eslint-plugin-boundaries` por módulo e no compartilhado, resolver de `.ts`; módulo usa outro só pela aplicação, a partir da infraestrutura. Motivo: ADR-002 do produto aplicado por ferramenta.
- **ADR-001.20 — Contexto da requisição** (spec 001-fundacao). Decisão: `req.contexto` (requestId, ip, usuarioId, organizacaoId, chaveApiId), `IdentidadeRequisicao.definir` para os guards e `@Contexto()`. Motivo: Um ponto único para autoria, logs, idempotência e limites.
- **ADR-001.21 — Filas** (spec 001-fundacao). Decisão: Conexão por opções da `REDIS_URL`; padrões: 5 tentativas, backoff exponencial 2 s com jitter, retenção de concluídas 1 dia e falhas 7 dias. Motivo: Padrões seguros para todas as filas.
- **ADR-001.22 — Docker e compose** (spec 001-fundacao). Decisão: Compose `wabazsms` com postgres:18.6, redis:8.10.2 (AOF, noeviction), seaweedfs:4.50 e mailpit:v1.31.4; Dockerfile multiestágio com `USER node` e `tini`. Motivo: Tags fixas conferidas no Docker Hub, presentes nesta máquina.
- **ADR-001.23 — Cobertura e sufixos de adaptador real** (spec 001-fundacao). Decisão: Adaptadores contra PostgreSQL/Redis reais terminam em `.prisma.ts`/`.redis.ts` (e `.semeador.ts`), ficam fora da cobertura do `pnpm test` e são cobertos por `pnpm test:integration`. Motivo: Regra única por nome, sem falsificar ORM.
- **ADR-001.24 — Ajustes de implementação da fundação** (spec 001-fundacao). Decisão: CORS de origem fixa; CSP de `/v1/docs` com `style-src 'unsafe-inline'`; saúde responde pelo `Response`; `pnpm check` gera o cliente Prisma antes de checar. Motivo: Comportamento verificado nos testes e na API rodando.
- **ADR-002.1 — Sessão opaca no Redis com hash do token** (spec 002-identidade-acesso, ADR-001). Decisão: cookie `wabazsms_sessao` com 32 bytes aleatórios; Redis guarda só o SHA-256 (`sessao:<hash>`), TTL deslizante de 24 h limitado a 7 dias, SET `usuario:<id>:sessoes`; sessão nova a cada login e ao ativar 2FA. Motivo: vazamento do Redis não entrega sessão válida e derrubar é apagar chaves; JWT não derruba.
- **ADR-002.2 — Núcleo de organizações nasce na spec 002** (spec 002-identidade-acesso, ADR-002). Decisão: tabelas `organizacoes` e `membros` e os casos de uso criar organização inicial e listar organizações do usuário no módulo `organizacoes`; a 003 acrescenta o resto. Motivo: a 002 fica executável e testável sozinha.
- **ADR-002.3 — Organização inicial quando a conta fica completa** (spec 002-identidade-acesso, ADR-003). Decisão: criada quando e-mail confirmado e documento coexistem pela primeira vez (confirmação ou completar cadastro do Google), na mesma transação. Motivo: organização precisa de documento (RF-ORG-06).
- **ADR-002.4 — Desafio de 2FA em cookie próprio** (spec 002-identidade-acesso, ADR-004). Decisão: desafio no Redis (300 s, 5 erros) referenciado pelo cookie `HttpOnly` `wabazsms_desafio_2fa` (`Path=/v1/autenticacao`). Motivo: mesmo mecanismo para senha e Google, sem token no corpo.
- **ADR-002.5 — argon2id nativo do Node** (spec 002-identidade-acesso, ADR-005). Decisão: `crypto.argon2` com hash PHC (`$argon2id$v=19$...`, sal 16 bytes, hash 32 bytes) e `precisaRehash` pelos parâmetros. Motivo: sem dependência nativa de terceiros; a porta isola a troca.
- **ADR-002.6 — TOTP e base32 próprios** (spec 002-identidade-acesso, ADR-006). Decisão: RFC 6238 (SHA-1, 6 dígitos, 30 s, ±1 passo, sem reuso de passo) e RFC 4648 no domínio, testados com os vetores oficiais; o app desenha o QR Code da URI `otpauth://`. Motivo: ~60 linhas verificáveis em vez de dependência.
- **ADR-002.7 — Cadastro informa e-mail já cadastrado** (spec 002-identidade-acesso, ADR-007). Decisão: 409 `IDENTIDADE_EMAIL_JA_CADASTRADO`; login e redefinição continuam genéricos. Motivo: Turnstile e limite por IP tornam a enumeração cara.
- **ADR-002.8 — Redefinir senha encerra sessões e avisa** (spec 002-identidade-acesso, ADR-008). Decisão: todas as sessões encerradas e e-mail `SENHA_ALTERADA`. Motivo: quem roubou a sessão perde o acesso (ASVS 2).
- **ADR-002.9 — Limite por conta além do limite por IP** (spec 002-identidade-acesso, ADR-009). Decisão: 10 falhas por conta em 15 min bloqueiam o login dela por 15 min (chave `limite:login-conta:<sha256 do e-mail>`). Motivo: ataque distribuído contra uma conta; bloqueio permanente viraria negação de serviço.
- **ADR-002.10 — Super Admin por comando** (spec 002-identidade-acesso, ADR-010). Decisão: `pnpm admin:definir-perfil -- --email --perfil SUPER_ADMIN|SUPORTE|NENHUM` só promove conta existente, audita e encerra sessões. Motivo: sem senha em linha de comando nem rota de bootstrap.
- **ADR-002.11 — E-mails por fila com link cifrado no job** (spec 002-identidade-acesso, ADR-011). Decisão: fila `notificacoes-email` no módulo `notificacoes`; o link com token vai cifrado (AES-256-GCM) em `parametrosSensiveis`; `jobId` `email-<modelo>-<idAssunto>`. Motivo: o e-mail sobrevive a reinício e o token não fica legível no Redis.
- **ADR-002.12 — Guarda de sessão com falha fechada** (spec 002-identidade-acesso, ADR-012). Decisão: decorators de acesso em `compartilhado/apresentacao/acesso`; rota sem política responde 403 `ACESSO_ROTA_SEM_POLITICA`; `Authorization: Bearer` responde 401 até a spec 009; validação centralizada em `ValidarSessaoCasoDeUso`. Motivo: esquecer o decorator não abre rota.
- **ADR-002.13 — Turnstile: ações e chave de teste** (spec 002-identidade-acesso, ADR-013). Decisão: ações `cadastro`, `login`, `redefinicao`; `action` só não é conferida com `result_with_testing_key`; token ausente vira 403 sem chamar o Siteverify; até 3 tentativas de 5 s com o mesmo `idempotency_key`. Motivo: ambiente local funciona com a chave de teste, que produção recusa.
- **ADR-002.14 — Detalhes de contrato de sessão, desafio e e-mail** (spec 002-identidade-acesso, ADR-014). Decisão: ativar 2FA encerra todas as outras sessões; índice `usuario:<id>:desafios`; `segundo-fator` devolve `retorno`; `email/confirmar` com limite por IP; reenvio limitado pelo `LimitadorRequisicoes` (`reenvio-confirmacao:<id>`, 1 h); `ultimo_acesso_em` só é lido (a 003 atualiza). Motivo: contrato completo e nada pendurado no Redis.
- **ADR-002.15 — Segredo TOTP em `text` e ator SISTEMA no comando** (spec 002-identidade-acesso, ADR-015). Decisão: `segredo_cifrado` é `text` no formato do `Cifrador`; o comando audita com ator `SISTEMA` e `dados.origem = "COMANDO"`. Motivo: formato único de dado cifrado; o comando não tem usuário logado.
- **ADR-002.16 — `organizacoes` sem `forwardRef`** (spec 002-identidade-acesso, ADR-016). Decisão: só `identidade` depende de `organizacoes`, pelo `OrganizacoesAdaptador` em `identidade/infraestrutura`; `forwardRef` fica para a 003 se ela precisar. Motivo: não havia dependência circular no código.
- **ADR-002.17 — Seed e comando de perfil** (spec 002-identidade-acesso, ADR-017). Decisão: seed cria a organização inicial pelo caso de uso e a "Organização Exemplo" com `upsert` do Prisma; o comando roda de `dist` sem build (container sem dependências de desenvolvimento) e a lógica fica em `definir-perfil.comando.ts`. Motivo: seed idempotente sem antecipar a 003; comando utilizável no container.
- **ADR-002.18 — Testes com providers trocados e captura de log** (spec 002-identidade-acesso, ADR-018). Decisão: `criarAplicacao(controladores, substituicoes)` troca Turnstile, OIDC, `EnviadorEmail`, organização inicial e parâmetros do Pino por falsos locais; documento, senha, TOTP e base32 com cobertura de 100%. Motivo: a configuração é lida na importação; testes sem rede externa nem chave real.
- **ADR-002.19 — CSRF de login por SameSite e Turnstile** (spec 002-identidade-acesso, ADR-019). Decisão: a guarda de `Origin` continua agindo só com cookie de sessão; cadastro e login ficam cobertos por corpo JSON, `SameSite=Lax` e Turnstile. Motivo: não muda o contrato da fundação.
- **ADR-003.1 — Permissões nomeadas num catálogo de domínio** (spec 003-organizacoes-equipe, ADR-001). Decisão: catálogo único `<area>:<acao>` com perfis e exigência de 2FA; rotas declaram permissão, nunca perfil; `SessaoAtual` devolve as permissões utilizáveis. Motivo: a matriz muda num lugar só e o app esconde botões pela mesma fonte da API.
- **ADR-003.2 — 2FA nas permissões exclusivas do Admin e em toda a plataforma** (spec 003-organizacoes-equipe, ADR-002). Decisão: exigem 2FA (com a sessão verificada) `organizacao:editar`, `equipe:gerenciar`, `meta:gerenciar`, `integracoes:gerenciar` e todas as `plataforma:*`; ações divididas com Operador ou Financeiro não exigem. Interpretação do RF-AUT-09. Motivo: protege o controle da conta sem barrar a primeira compra.
- **ADR-003.3 — Aceite de convite no cadastro da 002** (spec 003-organizacoes-equipe, ADR-003). Decisão: `POST /v1/autenticacao/cadastro` aceita `tokenConvite`, pela porta `ConvitesPorta`; o e-mail fica confirmado. Motivo: uma rota de cadastro só e o cookie escrito num lugar só.
- **ADR-003.4 — Desativar ou remover membro encerra todas as sessões do usuário** (spec 003-organizacoes-equipe, ADR-004). Decisão: `EncerrarSessoesDoUsuario` depois do commit, mesmo que o usuário seja de outras organizações. Motivo: leitura literal do RF-AUT-12 e corte imediato do acesso.
- **ADR-003.5 — Remover apaga o vínculo** (spec 003-organizacoes-equipe, ADR-005). Decisão: `DELETE` da linha de `membros`; o histórico fica na auditoria. Motivo: permite convidar a mesma pessoa de novo sem terceiro estado.
- **ADR-003.6 — Último Admin com bloqueio da organização** (spec 003-organizacoes-equipe, ADR-006). Decisão: ações que podem reduzir Admins bloqueiam a linha da organização (`FOR UPDATE`) e contam só `ADMIN` `ATIVO` com usuário `ATIVO`. Motivo: evita a corrida de dois Admins rebaixando um ao outro.
- **ADR-003.7 — Notificação síncrona e deduplicada; plataforma sem SSE** (spec 003-organizacoes-equipe, ADR-007). Decisão: `CriarNotificacao` participa da transação de quem chama, ignora duplicata pela chave; `notificacao.criada` só com organização. Motivo: sem fila extra; retentativa não duplica.
- **ADR-003.8 — SSE com `@Sse()` e revalidação no batimento** (spec 003-organizacoes-equipe, ADR-008). Decisão: batimento `ping` a cada 25 s revalida sessão, membro e organização ativa; eventos com `usuarioId` filtrados no servidor. Motivo: recurso nativo do NestJS; acesso cortado em até 25 s.
- **ADR-003.9 — Ordem das guardas pela ordem dos módulos** (spec 003-organizacoes-equipe, ADR-009). Decisão: o `AppModulo` importa a identidade antes de `organizacoes` e `notificacoes`; a `PermissaoGuarda` sem usuário ou sessão no contexto responde 401 e loga cada recusa. Motivo: sem guarda composta; falha fechada.
- **ADR-003.10 — Nomes das permissões no compartilhado** (spec 003-organizacoes-equipe, ADR-010). Decisão: nomes e `@ExigePermissao` em `compartilhado`, perfis e 2FA no catálogo de `organizacoes`; rota que mistura escopos quebra a subida. Motivo: todos os módulos usam o decorator sem importar `organizacoes`.
- **ADR-003.11 — Rotas que gravam a sessão na identidade; `forwardRef` entre identidade, organizações e notificações** (spec 003-organizacoes-equipe, ADR-011). Decisão: troca de organização ativa e aceite de convite com conta ficam no controlador de sessões da identidade, por portas; identidade exporta `BuscarUsuarioPorEmail` e `ListarUsuariosPorPerfilPlataforma`. Ajusta a ADR-002.16. Motivo: sessão e cookie continuam num módulo só.
- **ADR-003.12 — Bloqueio da organização com `$queryRaw`** (spec 003-organizacoes-equipe, ADR-012). Decisão: `SELECT ... FOR UPDATE` parametrizado no repositório em vez de TypedSQL. Motivo: uma consulta de uma linha não justifica a geração do TypedSQL, que precisa de banco.
- **ADR-003.13 — Token e e-mail de convite** (spec 003-organizacoes-equipe, ADR-013). Decisão: gerador próprio (32 bytes `base64url`, SHA-256 guardado); modelo `CONVITE` com link cifrado no job e `jobId` `email-CONVITE-<id>-<envios>`. Motivo: o token nunca fica em texto no Redis e cada reenvio é um job novo.
- **ADR-003.14 — Acesso com organização bloqueada ou membro desativado** (spec 003-organizacoes-equipe, ADR-014). Decisão: `permissoes: []` na `SessaoAtual`; o último Admin considera o status do usuário. Motivo: o app não mostra ação que a API recusaria.
- **ADR-003.15 — Limite de convites só dos vigentes; `tokenConvite` no cadastro** (spec 003-organizacoes-equipe, ADR-015). Decisão: o limite de 50 conta pendentes válidos; pendente vencido do mesmo e-mail é cancelado ao convidar de novo; `CadastrarUsuario` troca `emailJaConfirmado` por `tokenConvite` e aceita o convite na mesma transação. Motivo: convite vencido não ocupa vaga; conta e aceite atômicos.
- **ADR-003.16 — Avisos de provedor pela notificação no app** (spec 003-organizacoes-equipe, ADR-016). Decisão: `NotificadorNotificacoesAdaptador` notifica os Super Admins sem organização, com chave `<tipo>:provedor:<codigo>:<AAAA-MM-DD>`; notificação mal formada é erro de programação (500). Motivo: o aviso não se repete no dia e volta se o problema voltar.
- **ADR-003.17 — Revalidação do SSE pela `ValidarSessao`** (spec 003-organizacoes-equipe, ADR-017). Decisão: cada batimento usa a mesma regra da guarda; erro inesperado fecha o fluxo sem motivo; limpeza diária na fila `notificacoes-manutencao`. Motivo: uma regra só; a sessão não expira por inatividade com o SSE aberto (aceito).
- **ADR-003.18 — Migração gerada sem banco** (spec 003-organizacoes-equipe, ADR-018). Decisão: `organizacoes_equipe` gerada com `prisma migrate diff` entre schemas, mais índices parciais à mão; integração escrita e não executada (Docker parado). Motivo: rodar `prisma migrate dev` e `pnpm test:integration` quando o Docker voltar.
- **ADR-004.1 — Saldo acumulado em cada lançamento** (spec 004-carteira-pix, ADR-001). Decisão: cada lançamento grava efeitos, saldos depois dele e `sequencia` por carteira; o saldo atual é o do último lançamento lido com a carteira bloqueada; `CHECK` impede saldo negativo e gatilho impede alteração. Motivo: leitura O(1) e trilha conferível pela soma dos efeitos.
- **ADR-004.2 — Carteira criada na primeira operação** (spec 004-carteira-pix, ADR-002). Decisão: `INSERT ... ON CONFLICT DO NOTHING` na primeira movimentação; sem carteira, o saldo é zero. Motivo: organização nova não precisa de passo extra.
- **ADR-004.3 — Reserva por referência, captura e liberação integrais** (spec 004-carteira-pix, ADR-003). Decisão: uma reserva por referência; captura ou liberação do valor inteiro; repetir devolve o resultado gravado. Motivo: pedido e landing repetem com segurança.
- **ADR-004.4 — Cobrança direta = RESERVA + CAPTURA** (spec 004-carteira-pix, ADR-004). Decisão: na mesma transação. Motivo: o extrato mostra o caminho de sempre.
- **ADR-004.5 — Ajuste com sinal e motivo** (spec 004-carteira-pix, ADR-005). Decisão: ajuste do Super Admin não deixa o saldo negativo e o motivo aparece no extrato. Motivo: correção auditável.
- **ADR-004.6 — Estorno até o capturado, um por referência** (spec 004-carteira-pix, ADR-006). Decisão: volta ao disponível; repetir responde 409 `CARTEIRA_ESTORNO_JA_REALIZADO`. Motivo: sem estorno duplicado.
- **ADR-004.7 — Aceite dos Termos por usuário e versão** (spec 004-carteira-pix, ADR-007). Decisão: rota própria `POST /v1/carteira/termos/aceitar`; versão nova exige novo aceite. Motivo: prova do aceite antes da primeira recarga.
- **ADR-004.8 — Recarga em três passos com chave de idempotência** (spec 004-carteira-pix, ADR-008). Decisão: grava `PENDENTE`, cria a order fora da transação com `X-Idempotency-Key` = id da recarga e grava a cobrança; a varredura recupera as sem referência. Motivo: nenhuma order perdida nem duplicada.
- **ADR-004.9 — Webhook só enfileira; crédito pela consulta** (spec 004-carteira-pix, ADR-009). Decisão: credita só `processed/accredited` com valor e aplicação conferidos; divergência, devolução e contestação vão para `EM_ANALISE` sem débito automático. Motivo: nunca creditar pelo corpo do webhook.
- **ADR-004.10 — Pix simulado com a mesma conciliação** (spec 004-carteira-pix, ADR-010). Decisão: `PixSimuladoAdaptador` com estado no Redis; a simulação enfileira a conciliação real; produção recusa o adaptador. Motivo: o caminho de crédito local é o de produção.
- **ADR-004.11 — `faltaCentavos` no Problem Details** (spec 004-carteira-pix, ADR-011). Decisão: `ErroDominio.extensoes` copiadas para a raiz do Problem Details. Motivo: o app preenche a recarga sem ler texto.
- **ADR-004.12 — Livro-caixa como trilha; auditoria das ações humanas e externas** (spec 004-carteira-pix, ADR-012). Decisão: crédito, ajuste, estorno e aceite dos Termos também vão para `auditoria`. Motivo: evita duas trilhas iguais por reserva.
- **ADR-004.13 — Movimentação única e um `carteira.atualizada` por transação** (spec 004-carteira-pix, ADR-013). Decisão: `MovimentacaoCarteira` bloqueia com `$executeRaw`/`$queryRaw` (sem TypedSQL), audita dentro da transação e usa `aposConfirmar(acao, chave)` para publicar só o saldo final. Motivo: uma regra de concorrência e idempotência para todos os casos de uso.
- **ADR-004.14 — Erros e utilitários de domínio compartilhados** (spec 004-carteira-pix, ADR-014). Decisão: códigos `CARTEIRA_VALOR_INVALIDO`, `CARTEIRA_MOTIVO_INVALIDO`, `CARTEIRA_PERIODO_INVALIDO`; códigos usados por dois módulos são criados em cada um; limites da recarga, fuso de São Paulo e duração ISO em `compartilhado/dominio`. Motivo: o ESLint de fronteiras proíbe domínio importar outro.
- **ADR-004.15 — Contrato fino dos casos de uso de dinheiro** (spec 004-carteira-pix, ADR-015). Decisão: `AjustarSaldo` com `valor: Dinheiro` com sinal, `autor` e `ajusteId` opcional (fixo = idempotente). Motivo: `Dinheiro` em toda a fronteira; seed repetível.
- **ADR-004.16 — Conciliação: localização e bordas** (spec 004-carteira-pix, ADR-016). Decisão: acha pela referência conferindo o `external_reference`, ou pelo `external_reference` quando falta referência; `EM_ANALISE` nunca muda sozinha; devolução ou contestação de recarga não confirmada vira `FALHOU`. Motivo: dinheiro recebido nunca fica sem dono.
- **ADR-004.17 — Cliente do Mercado Pago** (spec 004-carteira-pix, ADR-017). Decisão: só `data.id` e `type` da query; 423, 429, 5xx e rede são temporários; order de outra aplicação é definitiva; log só com operação, status, duração e códigos; quatro variáveis obrigatórias; validade do Pix de 30 min a 30 dias. Motivo: guia oficial e RNF07; não medido com Mercado Pago real.
- **ADR-004.18 — Detalhes do Pix simulado** (spec 004-carteira-pix, ADR-018). Decisão: referência `SIM-<id>`, Copia e Cola `PIX-SIMULADO-<id>`, TTL de 24 h no Redis, simulação 202 só para recarga `SIMULADO` `PENDENTE`. Motivo: mesmo comportamento observável, sem rede.
- **ADR-004.19 — CSV do extrato em fluxo** (spec 004-carteira-pix, ADR-019). Decisão: neutralização por célula, lotes de 1 000 por `sequencia`, limite conferido antes do primeiro byte, nome com a data de São Paulo. Motivo: arquivo grande sem estourar memória.
- **ADR-004.20 — Avisos depois do commit** (spec 004-carteira-pix, ADR-020). Decisão: notificação, e-mail `RECARGA_CONFIRMADA` e aviso de análise ao Super Admin no `aposConfirmar`; falha é logada e não desfaz o crédito. Motivo: o crédito é a verdade.
- **ADR-004.21 — Seed local da carteira** (spec 004-carteira-pix, ADR-021). Decisão: ajuste de R$ 200,00 com id fixo, aceite do Admin e recarga `CONFIRMADA` simulada de R$ 50,00 creditada pela porta. Motivo: idempotente e pelo caminho real de crédito.
- **ADR-004.22 — Migração sem banco** (spec 004-carteira-pix, ADR-022). Decisão: `carteira_pix` gerada com `prisma migrate diff` mais CHECKs, gatilho e índice parcial à mão; integração escrita e não executada (Docker parado); DI do `AppModulo` e OpenAPI validados. Motivo: rodar `pnpm prisma:migrar`, `pnpm test:integration` e `pnpm seed:local` quando o Docker voltar.
- **ADR-005.1 — Migração `provedores_roteamento` com índice parcial manual** (spec 005-provedores-roteamento). Decisão: SQL de `provedores`, `tentativas` e `cotacoes_dolar` gerado pelo Prisma depois das migrações da 002 (pasta `<timestamp>_provedores_roteamento`), com o índice parcial `tentativas_codigo_recebido_idx` acrescentado à mão. Motivo: a 005 foi feita numa cópia paralela à 002; a migração provisória da cópia foi descartada para manter a ordem.
- **ADR-005.2 — Sem FK para pedido, organização e autor da cotação** (spec 005-provedores-roteamento). Decisão: `tentativas.pedido_id`, `organizacao_id` e `cotacoes_dolar.registrada_por_usuario_id` são UUID sem FK; só `tentativas.provedor_id` tem FK. Motivo: As tabelas de pedidos (006) e usuários (002) não existem nesta spec; as donas acrescentam a FK.
- **ADR-005.3 — Estratégias e fallback do Gold** (spec 005-provedores-roteamento). Decisão: Bronze e Silver usam a mesma `EstrategiaMenorCusto`; o Gold ordena por taxa de entrega e, quando o preço premium não cabe no preço de venda, usa a oferta comum do mesmo fornecedor. Motivo: A spec só diferencia Bronze e Silver pelo preço de venda; o RF11 (nunca abaixo do custo) vale antes do premium.
- **ADR-005.4 — Repetição de cancelamento e conclusão pendentes** (spec 005-provedores-roteamento). Decisão: Variável nova `PROVEDORES_REPETICAO_SEGUNDOS` (30); cada repetição é um job novo com id `cancelar-<id>-<ms>`/`concluir-<id>-<ms>`; cancelamento cedo espera até `cancelavel_apos` + 1 s. Motivo: A spec manda repetir sem fixar o intervalo; id novo evita colisão com job concluído do BullMQ.
- **ADR-005.5 — Limite por fornecedor e ofertas num único job** (spec 005-provedores-roteamento). Decisão: Reuso do `LimitadorRequisicoes` da fundação com chave `provedores:<codigo>`; atualização de ofertas e saldos em um job periódico que chama os fornecedores em paralelo, cada falha isolada. Motivo: Sem porta nova para limite; um fornecedor lento não atrasa os outros.
- **ADR-005.6 — Detalhes de protocolo por fornecedor** (spec 005-provedores-roteamento). Decisão: sms24h com novo SMS a 0%; `maxPrice` do SVN pela flag de configuração `enviaPrecoMaximo`; serviço ausente na tabela de preços = indisponível, não erro; OnlineSim cancela com `ban=1` e saldo = `balance − zbalance`; ChipSMS sem chamada de conclusão e recusas mapeadas pela mensagem normalizada. Motivo: Comportamento descrito nos guias; nenhum fornecedor real foi chamado (não medido com fornecedor real).
- **ADR-005.7 — Varredura de tentativas** (spec 005-provedores-roteamento). Decisão: A varredura reagenda consulta perdida, marca `INCERTA` compra presa em `COMPRANDO` e encerra tentativa passados prazo do fornecedor + 60 s; conferência de jobs por `tentativasComJob` no BullMQ. Motivo: Recupera reinício de processo sem duplicar job.
- **ADR-005.8 — Resumo e privacidade do código** (spec 005-provedores-roteamento). Decisão: `custoSemCodigo` soma toda tentativa cancelada sem código, qualquer motivo; a visão do painel (`ListarTentativas`) nunca inclui o código SMS. Motivo: Mede o custo perdido real; o código só interessa ao cliente do pedido.
- **ADR-005.9 — Webhooks públicos e fora do OpenAPI** (spec 005-provedores-roteamento). Decisão: `WebhooksProvedoresControlador` com `@Publica()` da 002 e `@ApiExcludeController`; sem limite por IP; a guarda de `Origin` não age (não há cookie). Motivo: rotas de fornecedor não são contrato do app; a autenticação é HMAC ou token secreto; sem `@Publica()` a guarda global de sessão responderia 401.
- **ADR-005.10 — Notificação de Super Admin por porta** (spec 005-provedores-roteamento). Decisão: `NOTIFICADOR_PLATAFORMA`; desde a spec 003 implementada pelo `NotificadorNotificacoesAdaptador` com `CriarNotificacaoCasoDeUso` (`{ perfilPlataforma: "SUPER_ADMIN" }`, chave diária por provedor, ADR-003.16); o adaptador de log foi removido. Motivo: a 005 veio antes da 003 e a interface já tinha o formato do caso de uso.
- **ADR-005.11 — Detecção de tempo esgotado sem `instanceof`** (spec 005-provedores-roteamento). Decisão: O cliente HTTP identifica o `TimeoutError` do `AbortSignal.timeout` pelo `name` do erro. Motivo: O `DOMException` pode vir de outro realm e falhar em `instanceof Error`, o que transformaria tempo esgotado (compra `INCERTA`) em falha comum.
- **ADR-005.12 — Saldo de um fornecedor sem linha** (spec 005-provedores-roteamento). Decisão: `AtualizarSaldos` para um código sem linha ou sem credencial falha com `PROVEDORES_CREDENCIAL_AUSENTE`; a rotina periódica só lê os ativos. Motivo: Erro explícito para o painel em vez de silêncio.
- **ADR-005.13 — Simulado sempre ativo no seed local** (spec 005-provedores-roteamento). Decisão: `ProvedoresSemeador` cria os cinco fornecedores e, se o `SIMULADO` já existe inativo, reativa-o; os demais nascem inativos e sem credencial. Motivo: o ambiente local depende do Simulado (DP-16) e o seed precisa ser idempotente.

## Questões em aberto

- As listadas no PRD do produto, seção "Questões em aberto e riscos".
- Forma de servir as landings: renderização pela API (DP-14 do PRD do produto).
