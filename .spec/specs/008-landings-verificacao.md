# Spec 008 — Landings de verificação

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes
> do código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`) e do PRD técnico
> (`.spec/prd.md`) e os referencia.

| Campo | Valor |
|-------|-------|
| ID | 008 |
| Slug | `landings-verificacao` |
| Status | Concluída |
| Criada em | 2026-12-03 |
| Atualizada em | 2026-12-07 |
| Responsável | Gabriel (decisões provisórias do agente) |

## Objetivo

Permitir que Admin e Operador montem, por um formulário guiado com modelos prontos, uma
página institucional temporária da empresa, publiquem-na por 24, 48 ou 72 horas num
subdomínio isolado pagando com a carteira, renovem o prazo e tenham a página retirada do
ar sozinha no vencimento, para apoiar a verificação da empresa na Meta (HU06 do PRD;
RF-LP-01 a RF-LP-09).

## Contexto

O conteúdo vem do cliente e é não confiável: risco de XSS e de phishing num domínio da
Cronn (ADR-011 do PRD). As decisões provisórias fecham o que estava aberto: a API
renderiza a landing pelo cabeçalho `Host` com HTML gerado no servidor, sem cookie, e serve
as imagens a partir do S3 (DP-14); renovação até 7 dias depois do vencimento, somando o
prazo, e dados apagados 30 dias depois de vencer (DP-05); imagens até 5 MB e
4000 × 4000 px, JPEG, PNG ou WebP, aviso 6 h antes de vencer (DP-22); armazenamento por
porta S3 genérica (DP-13). A fundação (001) entrega `ArmazenamentoObjetos`, o
`Idempotency-Key`, o limitador e a auditoria; a carteira (004) entrega a cobrança direta
no livro-caixa; organizações (003) entregam permissões e notificações. O protótipo
(`../wabazsms-docs/prototipo/`) define as etapas, os três modelos visuais, as cores e os
estilos usados aqui.

## Escopo

**Dentro do escopo**
- Rascunho com formulário em etapas: empresa, contato, institucional, legal, identidade
  visual; prévia; publicação.
- Três modelos visuais prontos (Corporativo, Moderno, Minimalista), paleta de cores
  sugerida, cor livre `#RRGGBB` e três estilos (Claro, Suave, Escuro).
- Endereço (slug) único, gerado do nome da empresa e editável até a primeira publicação.
- Textos padrão de Política de Privacidade e Termos de Uso com o nome da empresa,
  editáveis.
- Upload de logotipo e de imagens da galeria, validadas e regravadas, guardadas no S3.
- Prévia por link temporário no próprio domínio das landings.
- Publicação e renovação cobradas da carteira na mesma transação, com `Idempotency-Key`
  e confirmação do aviso de que a landing não garante aprovação pela Meta.
- Preços por prazo em tabela configurável (padrão do RF-LP-02), lidos pelo app e
  alterados pelo Super Admin na spec 010.
- Renderização pela API em `<slug>.<LANDING_DOMINIO_BASE>` com CSP estrita e sem cookie.
- Retirada automática, aviso 6 h antes, limpeza 30 dias depois do vencimento.
- Retirada forçada pela plataforma (caso de uso usado pela rota da spec 010).

**Fora do escopo**
- Domínio próprio do cliente (PRD, Escopo).
- Consulta do CNPJ na Receita (DP-10): só dígitos verificadores.
- Reembolso de landing retirada antes do prazo, por qualquer motivo.
- HTML, Markdown, CSS ou script do cliente; formulário de contato na página; analytics.
- Duplicar landing, histórico de versões do conteúdo, agendamento de publicação.
- Gerador de Links (DP-09).
- Telas do app (repositório `wabazsms-app`).

## Histórias de usuário

- **HU01** — Como Admin ou Operador, quero montar a página da empresa preenchendo um
  formulário em etapas com modelos prontos, para não precisar de designer nem de
  programador. (PRD HU06)
- **HU02** — Como Admin ou Operador, quero ver a prévia antes de pagar, para conferir o
  resultado.
- **HU03** — Como Admin ou Operador, quero publicar por 24, 48 ou 72 horas pagando com a
  carteira, para ter a página no ar durante a análise da Meta.
- **HU04** — Como Admin ou Operador, quero renovar o prazo, para manter a página no ar se
  a análise demorar.
- **HU05** — Como cliente, quero ser avisado antes de a página sair do ar, para decidir
  se renovo.
- **HU06** — Como visitante (inclusive o analista da Meta), quero abrir a página pelo
  endereço publicado, para conhecer a empresa.
- **HU07** — Como Cronn, quero que o conteúdo do cliente nunca execute código nem acesse a
  sessão do app, para evitar XSS e phishing no domínio da Cronn.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin e Operador da organização | Criam, editam, enviam imagens, publicam, renovam e excluem |
| Financeiro | Sem acesso (matriz de permissões, DP-08) |
| Visitante | Abre a landing publicada (sem login) |
| Super Admin (spec 010) | Altera preços e retira landing do ar |
| Fila de tarefas | Retira no vencimento, avisa antes, apaga dados depois de 30 dias |

## Requisitos Funcionais (EARS)

**Criação e edição**

- **RF01** (HU01) — QUANDO um Admin ou Operador com e-mail confirmado criar uma landing, o
  sistema DEVE gravá-la como `RASCUNHO` na organização ativa, com slug gerado do nome da
  empresa (ou do nome da landing) e único entre as landings não apagadas. _(evento)_
- **RF02** (HU01) — O sistema DEVE aceitar só os campos do formulário, validados por
  esquema estrito com tamanho máximo em todo texto, recusando campo desconhecido, e DEVE
  guardar os textos como texto puro. _(ubíquo)_
- **RF03** (HU01) — QUANDO uma seção do formulário for enviada, o sistema DEVE substituir
  só aquela seção e devolver a landing com a lista de pendências para publicar. _(evento)_
- **RF04** (HU01) — SE o slug informado não seguir o padrão (3 a 40 caracteres, minúsculas,
  dígitos e hífen, sem hífen no início ou no fim, sem começar com `xn--`), for reservado ou
  já estiver em uso, ENTÃO o sistema DEVE recusá-lo com o código correspondente. _(indesejado)_
- **RF05** (HU01) — ENQUANTO a landing já tiver sido publicada uma vez, o sistema DEVE
  recusar a troca do slug. _(estado)_
- **RF06** (HU01) — O sistema DEVE oferecer os modelos visuais, a paleta de cores, os
  estilos e os preços vigentes por prazo para o app. _(ubíquo)_
- **RF07** (HU01) — QUANDO o cliente pedir os textos legais padrão, o sistema DEVE devolver
  Política de Privacidade e Termos de Uso preenchidos com o nome da empresa, sem gravá-los,
  para que o cliente os edite e salve como texto. _(evento)_ (RF-LP-07)
- **RF08** (HU01) — ENQUANTO a landing estiver `RETIRADA` ou `APAGADA`, o sistema DEVE
  recusar edição, upload e publicação. _(estado)_

**Imagens**

- **RF09** (HU01, HU07) — QUANDO uma imagem for enviada, o sistema DEVE recusá-la se
  passar de 5 MB, se o tipo real pelos bytes não for JPEG, PNG ou WebP, se não decodificar
  sem aviso ou se passar de 4000 × 4000 px, e DEVE regravá-la em WebP sem metadados antes
  de gravar no S3 com nome gerado pelo sistema. _(evento)_ (RF-LP-06)
- **RF10** (HU01) — SE a landing já tiver um logotipo e seis imagens de galeria, ENTÃO o
  sistema DEVE recusar novo upload do mesmo uso com `LANDING_IMAGEM_LIMITE`; um logotipo
  novo substitui o anterior. _(indesejado)_
- **RF11** (HU01) — QUANDO uma imagem for removida ou a landing for apagada, o sistema DEVE
  apagar o objeto no S3. _(evento)_

**Prévia, publicação e renovação**

- **RF12** (HU02) — QUANDO o cliente pedir a prévia, o sistema DEVE devolver um endereço no
  domínio das landings com token aleatório válido por `LANDING_PREVIA_VALIDADE_SEGUNDOS`
  (padrão 1800), que renderiza o conteúdo atual em qualquer estado não apagado. _(evento)_
- **RF13** (HU03) — QUANDO o cliente publicar uma landing `RASCUNHO` escolhendo 24, 48 ou
  72 horas e confirmando `cienteSemGarantia: true`, o sistema DEVE, numa única transação,
  conferir as pendências, cobrar da carteira o preço vigente do prazo, gravar a publicação
  com o preço cobrado, mudar a landing para `PUBLICADA` com `venceEm = agora + prazo` e
  agendar a retirada e o aviso. _(evento)_ (RF-LP-02, RF-LP-08)
- **RF14** (HU03) — O sistema DEVE exigir o cabeçalho `Idempotency-Key` na publicação e na
  renovação; a mesma chave com o mesmo corpo DEVE devolver a resposta original sem nova
  cobrança. _(ubíquo)_
- **RF15** (HU03) — SE faltar campo obrigatório para publicar, ENTÃO o sistema DEVE recusar
  com `LANDING_INCOMPLETA` e a lista `erros` com cada campo pendente. _(indesejado)_
- **RF16** (HU03) — SE o saldo disponível for menor que o preço, ENTÃO o sistema DEVE
  recusar com `CARTEIRA_SALDO_INSUFICIENTE` informando quanto falta, sem mudar a landing.
  _(indesejado)_ (RF-CAR-08)
- **RF17** (HU03) — SE o prazo não tiver preço configurado, ENTÃO o sistema DEVE recusar com
  `LANDING_PRECO_INDISPONIVEL`. _(indesejado)_
- **RF18** (HU04) — QUANDO o cliente renovar uma landing `PUBLICADA`, ou `VENCIDA` há no
  máximo `LANDING_RENOVACAO_JANELA_DIAS` (padrão 7) dias, o sistema DEVE cobrar o prazo
  escolhido e definir `venceEm = max(venceEm atual, agora) + prazo`, voltando a landing para
  `PUBLICADA`, na mesma transação da cobrança. _(evento)_ (RF-LP-09, DP-05)
- **RF19** (HU04) — SE a renovação for pedida fora dessa janela, para landing `RASCUNHO`,
  `RETIRADA` ou `APAGADA`, ENTÃO o sistema DEVE recusar com o código correspondente sem
  cobrar. _(indesejado)_

**Vencimento, aviso e limpeza**

- **RF20** (HU05) — QUANDO faltar `LANDING_AVISO_ANTECEDENCIA_MS` (padrão 6 h) para o
  vencimento, o sistema DEVE criar uma única notificação no app `landing.perto_de_vencer`
  por vencimento, para quem publicou e para os Admins da organização. _(evento)_ (RF-NOT-02)
- **RF21** (HU03) — QUANDO `venceEm` passar, o sistema DEVE mudar a landing para `VENCIDA`;
  a renderização DEVE parar de servir a página a partir de `venceEm`, mesmo que a tarefa
  de retirada atrase. _(evento)_ (RF-LP-04)
- **RF22** (HU03) — QUANDO uma landing estiver `VENCIDA` ou `RETIRADA` há mais de
  `LANDING_RETENCAO_DIAS` (padrão 30) dias, o sistema DEVE apagar o conteúdo e as imagens,
  liberar o slug e marcar a landing como `APAGADA`, mantendo o registro das publicações
  pagas. _(evento)_ (DP-05)
- **RF23** (HU01) — QUANDO o cliente excluir uma landing `RASCUNHO` ou `VENCIDA`, o sistema
  DEVE apagá-la como no RF22 na hora; SE ela estiver `PUBLICADA`, ENTÃO o sistema DEVE
  recusar com `LANDING_NAO_PODE_EXCLUIR`. _(evento)_
- **RF24** (HU07) — QUANDO a plataforma retirar uma landing (spec 010), o sistema DEVE
  mudá-la para `RETIRADA` com o motivo, parar de servi-la na hora, impedir renovação e
  registrar a auditoria `landing.retirada`, sem reembolso. _(evento)_

**Renderização**

- **RF25** (HU06) — QUANDO chegar requisição `GET` ou `HEAD` com `Host` igual a
  `<slug>.<LANDING_DOMINIO_BASE>` (ignorando a porta), o sistema DEVE responder antes de
  qualquer rota `/v1`, servindo `/` (página), `/privacidade`, `/termos`, `/estilo.css` e
  `/imagens/<id>.webp` da landing `PUBLICADA` e não vencida, e 404 para qualquer outro
  caminho. _(evento)_ (RF-LP-03, DP-14)
- **RF26** (HU07) — O sistema DEVE gerar o HTML no servidor escapando todo texto do cliente,
  montar links só a partir de campos validados (`https:`, `mailto:`, `tel:` e WhatsApp) com
  `rel="noopener noreferrer nofollow"`, e NUNCA incluir script. _(ubíquo)_ (RF-LP-05)
- **RF27** (HU07) — O sistema DEVE responder no domínio das landings com
  `Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, sem `Set-Cookie` e
  sem ler cookie. _(ubíquo)_
- **RF28** (HU06) — SE a landing não existir, não estiver publicada, estiver vencida, a
  organização estiver bloqueada ou o método não for `GET`/`HEAD`, ENTÃO o sistema DEVE
  responder uma página genérica "Página indisponível" com 404 (ou 405 para método), sem
  revelar o motivo. _(indesejado)_
- **RF29** (HU02) — ONDE a requisição trouxer `?previa=<token>` válido para aquele slug, o
  sistema DEVE renderizar o conteúdo atual com `X-Robots-Tag: noindex, nofollow`,
  `Cache-Control: no-store` e `frame-ancestors` restrito à `APP_URL`, propagando o token
  nos links de estilo e imagens. _(opcional)_

## Requisitos Não-Funcionais

- **RNF01** — Renderização da página (`GET /` no host da landing): P95 ≤ 100 ms sem cache,
  com 10 mil landings no banco (busca por slug indexada).
- **RNF02** — Imagem servida pela API a partir do S3: P95 ≤ 300 ms para arquivo de até
  1 MB.
- **RNF03** — Validação e regravação de imagem de 5 MB e 4000 × 4000 px: P95 ≤ 2 s; o
  parser de multipart recusa acima de 5 MB sem ler o arquivo inteiro.
- **RNF04** — Retirada efetiva no vencimento: a página deixa de ser servida em até 1 s
  depois de `venceEm` (verificação na requisição); estado `VENCIDA` gravado em até 5 min
  (varredura).
- **RNF05** — Limites de requisição (limitador da 001): publicação e renovação na política
  `financeiro` (30 por minuto por organização, DP-22); upload na política nova
  `landingImagens` (`LIMITE_LANDING_IMAGENS_POR_MINUTO`, padrão 30 por organização); host
  das landings na política nova `landingPublica` (`LIMITE_LANDING_PUBLICA_POR_MINUTO`,
  padrão 120 por IP), aplicada pelo próprio middleware de host chamando a porta
  `LimitadorRequisicoes` (o interceptor global não roda fora das rotas `/v1`).
- **RNF06** — Cobertura 100% na entidade `Landing` (estados, prazos, renovação) e no
  escape do renderizador; ≥ 80% no módulo; publicação e renovação com teste de integração
  (Testcontainers) da atomicidade cobrança + estado.
- **RNF07** — Nenhum log com conteúdo do formulário, CNPJ, e-mail, telefone ou token de
  prévia (RNF-10).

## Design técnico

Módulo `src/modulos/landings` (skill `arquitetura`).

- **Domínio:** entidade `Landing` (estados `RASCUNHO`, `PUBLICADA`, `VENCIDA`, `RETIRADA`,
  `APAGADA`; regras de publicar, renovar, vencer, retirar, apagar e de pendências);
  `PublicacaoLanding`; objetos de valor `SlugLanding` (padrão e lista reservada),
  `PrazoLanding` (24, 48, 72), `CorHex`, `DadosLanding` (seções tipadas); `LandingErros`;
  textos legais padrão como função pura do nome da empresa (texto de produto, marcado como
  rascunho para revisão jurídica como no DP-07).
- **Aplicação:** `CriarLanding`, `AtualizarLanding`, `ObterLanding`, `ListarLandings`,
  `VerificarSlug`, `ObterTextosLegaisPadrao`, `ListarModelosLanding`, `ListarPrecosLanding`,
  `DefinirPrecoLanding` (usado pela 010), `EnviarImagemLanding`, `RemoverImagemLanding`,
  `GerarPreviaLanding`, `PublicarLanding`, `RenovarLanding`, `ExcluirLanding`,
  `VencerLanding`, `AvisarVencimentoLanding`, `VarrerLandings`, `ApagarLandingsVencidas`,
  `RetirarLanding` (usado pela 010), `ResolverLandingPublica` (para o renderizador).
- **Portas:** `LandingRepositorio`, `PrecoLandingRepositorio`, `ImagemLandingRepositorio`,
  `ProcessadorImagemPorta` (valida e regrava), `ArmazenamentoObjetos` (001),
  `CarteiraPorta` (cobrança direta da 004), `TokenPreviaPorta` (Redis),
  `OrganizacaoSituacaoPorta` (organização bloqueada, 003/010), `CriarNotificacao` (003),
  `RegistradorAuditoria`, `GeradorId`, `Relogio`, `GerenciadorTransacao` (001).
- **Infraestrutura:** repositórios Prisma; `SharpProcessadorImagem`; `TokenPreviaRedis`;
  `RenderizadorLanding` (gera HTML e CSS a partir de uma visão já escapada; um arquivo por
  modelo; função de escape única com teste próprio); `LandingHostMiddleware` (registrado
  antes do roteamento `/v1`, da sessão, do CORS e da guarda de `Origin`; atende o host das
  landings e encerra a resposta); processadores BullMQ.
- **Apresentação:** `LandingsControlador` (`/v1/landings`), `LandingPublicaControlador`
  (chamado pelo middleware para o host das landings).

### Fluxo de publicação (RF13)

1. Controlador valida o corpo, exige `Idempotency-Key` (001) e e-mail confirmado (002).
2. `PublicarLanding` abre transação: bloqueia a landing (`FOR UPDATE`), confere estado e
   pendências, lê o preço vigente, gera o id da publicação, chama a cobrança direta da 004
   com referência `{ tipo: 'LANDING_PUBLICACAO', id: publicacaoId }` (a restrição única do
   lançamento impede cobrança dupla), grava a publicação e a landing.
3. Depois do commit: auditoria `landing.publicada`, jobs `retirar-landing` e
   `avisar-vencimento-landing`. A 004 publica `carteira.atualizada`.
4. A renovação segue o mesmo fluxo com `tipo` da publicação `RENOVACAO` e auditoria
   `landing.renovada`.

### Tarefas em segundo plano

Fila `landings`:

| Job | `jobId` | Quando | Caso de uso |
|---|---|---|---|
| `retirar-landing` | `retirar-landing-<landingId>-<venceEmMs>` | atrasado até `venceEm` | `VencerLanding` (sem efeito se `venceEm` mudou por renovação) |
| `avisar-vencimento-landing` | `avisar-landing-<landingId>-<venceEmMs>` | atrasado até `venceEm − 6 h` | `AvisarVencimentoLanding` (grava `avisoVencimentoPara = venceEm`; repetição não duplica) |
| agendador `landings-varredura` | — | a cada `LANDING_VARREDURA_MS` (padrão 300 000) | `VarrerLandings`: vence e avisa o que os jobs perderam |
| agendador `landings-limpeza` | — | diário, 03:30 `America/Sao_Paulo` | `ApagarLandingsVencidas` em lotes de 100 |

### Renderização (RF25 a RF29)

- O middleware compara o `Host` (sem porta, minúsculo) com `*.${LANDING_DOMINIO_BASE}`; um
  único rótulo antes do domínio base é o slug. O próprio `LANDING_DOMINIO_BASE` sem slug
  responde 404.
- `ResolverLandingPublica` busca por slug e devolve uma visão de leitura só se a landing
  estiver `PUBLICADA`, `venceEm > agora` e a organização não estiver bloqueada (ou, com
  token de prévia válido para aquele slug, em qualquer estado diferente de `APAGADA`).
- HTML sem script; o CSS é gerado por modelo + estilo + cor validada e servido em
  `/estilo.css` (mesma origem, permitido por `style-src 'self'`); nenhum estilo inline.
- Textos multilinha viram parágrafos; links de redes sociais são montados a partir de
  identificadores validados (`https://instagram.com/<usuario>`,
  `https://facebook.com/<pagina>`, `https://www.linkedin.com/company/<pagina>`), site só
  `https://`, WhatsApp como `https://wa.me/<digitos>`, e-mail como `mailto:`.
- Cabeçalhos: os do RF27; `Strict-Transport-Security` em produção;
  `Cross-Origin-Resource-Policy: same-origin`; `Cache-Control: public, max-age=60` na página
  publicada e `no-store` na prévia; imagens `public, max-age=300`, `Content-Type:
  image/webp`.
- Navegadores resolvem `*.localhost` para o próprio computador; localmente a landing abre
  em `http://<slug>.lp.localhost:3333`.

### Contratos (API / dados)

Rotas `/v1/landings/*`: sessão (002), organização ativa, permissão `landings.gerenciar`
(Admin e Operador; nome proposto, usar o da 003 se já existir outro para o mesmo papel),
e-mail confirmado e cadastro completo (RF-AUT-06, DP-21) para criar, enviar imagem,
publicar e renovar. Rotas que alteram estado passam pela guarda de `Origin` (001).

| Método e rota | Descrição | Resposta |
|---|---|---|
| `GET /v1/landings/modelos` | Modelos, cores sugeridas e estilos | 200 `{ modelos, cores, estilos }` |
| `GET /v1/landings/precos` | Preços vigentes | 200 `{ itens: [{ prazoHoras, precoCentavos }] }` |
| `GET /v1/landings/verificar-slug?slug=` | Disponibilidade | 200 `{ disponivel, motivo }` |
| `GET /v1/landings` | Lista paginada; filtro `status` | 200 `{ itens, total, pagina, tamanho }` |
| `POST /v1/landings` | Cria rascunho `{ nome, slug?, dados? }` | 201 `LandingResposta` |
| `GET /v1/landings/{id}` | Detalhe | 200 `LandingResposta` |
| `PATCH /v1/landings/{id}` | `{ nome?, slug?, dados?: { empresa?, contato?, institucional?, legal?, identidadeVisual? } }` | 200 `LandingResposta` |
| `DELETE /v1/landings/{id}` | Exclui (RF23) | 204 |
| `GET /v1/landings/{id}/textos-legais-padrao` | RF07 | 200 `{ politicaPrivacidade, termosUso }` |
| `POST /v1/landings/{id}/imagens` | `multipart/form-data`: `arquivo`, `uso` (`LOGO`, `GALERIA`) | 201 `ImagemLandingResposta` |
| `GET /v1/landings/{id}/imagens/{imagemId}/conteudo` | Bytes WebP para o editor | 200 `image/webp` |
| `DELETE /v1/landings/{id}/imagens/{imagemId}` | Remove | 204 |
| `POST /v1/landings/{id}/previa` | RF12 | 201 `{ url, expiraEm }` |
| `POST /v1/landings/{id}/publicar` | `{ prazoHoras, cienteSemGarantia: true }` + `Idempotency-Key` | 201 `{ landing, publicacao }` |
| `POST /v1/landings/{id}/renovar` | `{ prazoHoras }` + `Idempotency-Key` | 201 `{ landing, publicacao }` |
| `GET /v1/landings/{id}/publicacoes` | Histórico de publicações pagas | 200 `{ itens }` |

`LandingResposta`:

```json
{
  "id": "0193...", "nome": "Site institucional Atlas", "slug": "atlas-comunicacao",
  "url": "https://atlas-comunicacao.lp.cronn.dev", "status": "PUBLICADA",
  "slugEditavel": false, "venceEm": "2026-12-05T15:40:00.000Z", "vencidaEm": null,
  "renovavelAte": null, "publicadaPrimeiraVezEm": "2026-12-03T15:40:00.000Z",
  "pendencias": [{ "campo": "institucional.servicos", "mensagem": "Inclua pelo menos um produto ou serviço." }],
  "dados": {
    "empresa": { "nomeEmpresa": "Atlas Comunicação Digital", "razaoSocial": "Atlas Comunicação Digital Ltda.",
                 "segmento": "Marketing e comunicação", "cnpj": "12345678000190", "anoFundacao": 2016,
                 "descricao": "Estratégia, mídia e atendimento digital." },
    "contato": { "telefone": "551130402210", "whatsapp": "5511988427310", "email": "contato@atlas.com.br",
                 "endereco": "Av. Paulista, 1374, 12º andar", "cidade": "São Paulo", "uf": "SP",
                 "pais": "Brasil", "horarioAtendimento": "Segunda a sexta, das 9h às 18h",
                 "redesSociais": { "instagram": "atlascomunicacao", "facebook": "atlascomunicacao",
                                   "linkedin": "atlas-comunicacao-digital", "site": "https://atlascomunicacao.com.br" } },
    "institucional": { "sobre": "Somos uma agência...", "servicos": [{ "titulo": "Estratégia digital", "descricao": "Planejamento..." }] },
    "legal": { "politicaPrivacidade": "...", "termosUso": "...", "informacoesAdicionais": "..." },
    "identidadeVisual": { "modelo": "CORPORATIVO", "corPrincipal": "#0f7a52", "estilo": "CLARO",
                          "logoImagemId": "0193...", "galeriaImagemIds": [] }
  },
  "imagens": [{ "id": "0193...", "uso": "LOGO", "largura": 512, "altura": 512, "tamanhoBytes": 20480 }],
  "criadoEm": "...", "atualizadoEm": "..."
}
```

Limites dos campos (esquemas `.strict()`, textos com `trim`, sem caracteres de controle
além de quebra de linha nos campos multilinha): `nome` 2..120; `nomeEmpresa` 2..120;
`razaoSocial` ≤ 150; `segmento` ≤ 80; `cnpj` 14 dígitos com dígitos verificadores
válidos (opcional); `anoFundacao` 1800..ano atual; `descricao` ≤ 300; `telefone` e
`whatsapp` 10..13 dígitos; `email` ≤ 254 e formato de e-mail; `endereco` ≤ 200; `cidade`
≤ 100; `uf` uma das 27 siglas; `pais` ≤ 60 (padrão "Brasil"); `horarioAtendimento` ≤ 120;
`instagram` 1..30 de `[A-Za-z0-9._]`; `facebook` 1..80 de `[A-Za-z0-9.-]`; `linkedin` 1..100
de `[A-Za-z0-9-]`; `site` URL `https:` ≤ 200 sem credenciais; `sobre` ≤ 3000; `servicos`
0..8 com `titulo` 1..80 e `descricao` ≤ 300; `politicaPrivacidade` e `termosUso` ≤ 20 000;
`informacoesAdicionais` ≤ 2000; `modelo` `CORPORATIVO` | `MODERNO` | `MINIMALISTA`;
`corPrincipal` `^#[0-9a-fA-F]{6}$`; `estilo` `CLARO` | `SUAVE` | `ESCURO`; ids de imagem
precisam pertencer à landing.

Obrigatórios para publicar (RF15): `empresa.nomeEmpresa`, `empresa.descricao`,
`contato.email`, `contato.whatsapp` ou `contato.telefone`, `contato.endereco`,
`contato.cidade`, `contato.uf`, `institucional.sobre`, ao menos um item em
`institucional.servicos`, `legal.politicaPrivacidade`, `legal.termosUso`.

Slugs reservados (lista fechada no domínio): `www`, `api`, `app`, `admin`, `painel`, `lp`,
`sms`, `mail`, `email`, `smtp`, `ftp`, `cdn`, `static`, `assets`, `status`, `suporte`,
`ajuda`, `docs`, `blog`, `cronn`, `wabaz`, `wabazsms`, `meta`, `facebook`, `instagram`,
`whatsapp`, `google`, `login`, `conta`, `pagamento`, `pix`, `banco`.

**Erros:** `LANDING_NAO_ENCONTRADA` (404), `LANDING_SLUG_INVALIDO` (400),
`LANDING_SLUG_INDISPONIVEL` (409), `LANDING_SLUG_NAO_EDITAVEL` (422),
`LANDING_EDICAO_NAO_PERMITIDA` (409), `LANDING_LIMITE_ORGANIZACAO` (422, mais de
`LANDING_MAXIMO_POR_ORGANIZACAO`, padrão 20, landings não apagadas),
`LANDING_INCOMPLETA` (422, com `erros`), `LANDING_PRAZO_INVALIDO` (400),
`LANDING_PRECO_INDISPONIVEL` (422), `LANDING_AVISO_NAO_CONFIRMADO` (400),
`LANDING_JA_PUBLICADA` (409), `LANDING_RENOVACAO_NAO_PERMITIDA` (422),
`LANDING_RENOVACAO_FORA_DO_PRAZO` (422), `LANDING_NAO_PODE_EXCLUIR` (409),
`LANDING_IMAGEM_TIPO_INVALIDO` (400), `LANDING_IMAGEM_GRANDE_DEMAIS` (400),
`LANDING_IMAGEM_DIMENSOES_INVALIDAS` (400), `LANDING_IMAGEM_CORROMPIDA` (400),
`LANDING_IMAGEM_LIMITE` (422), `LANDING_IMAGEM_NAO_ENCONTRADA` (404),
`LANDING_ARMAZENAMENTO_INDISPONIVEL` (503, `tipo` `INDISPONIVEL` da 001), e `CARTEIRA_SALDO_INSUFICIENTE` (422, da 004).
Exemplo: "A imagem precisa ser JPEG, PNG ou WebP. Envie outro arquivo."

**Modelo de dados** (`prisma/schema/landings.prisma`):

- `landings`: `id`, `organizacao_id`, `nome`, `slug?` (único; nulo quando `APAGADA`),
  `status` (`StatusLanding`), `dados` (`jsonb`, validado pelo esquema de domínio ao ler e
  gravar, com `versaoDados` int), `publicada_primeira_vez_em?`, `vence_em?`,
  `vencida_em?`, `aviso_vencimento_para?`, `retirada_em?`, `retirada_motivo?`,
  `retirada_por_usuario_id?`, `apagada_em?`, `criado_por_usuario_id`, `criado_em`,
  `atualizado_em`. Índices (`organizacao_id`, `status`, `criado_em`), (`status`,
  `vence_em`), (`status`, `vencida_em`).
- `landing_imagens`: `id`, `organizacao_id`, `landing_id` (FK, cascade), `uso`
  (`UsoImagemLanding`: `LOGO`, `GALERIA`), `chave_objeto` (`landings/<landingId>/<imagemId>.webp`),
  `largura`, `altura`, `tamanho_bytes`, `criado_em`.
- `landing_publicacoes`: `id`, `organizacao_id`, `landing_id` (FK, restrict), `tipo`
  (`PUBLICACAO`, `RENOVACAO`), `prazo_horas`, `preco_centavos` (`BigInt`), `vence_em_antes?`,
  `vence_em_depois`, `ciente_sem_garantia_em?`, `criado_por_usuario_id`, `criado_em`.
  Registro financeiro mantido por 5 anos (RNF-09).
- `precos_landing`: `prazo_horas` (PK, 24 | 48 | 72), `preco_centavos` (`BigInt`),
  `atualizado_em`, `atualizado_por_usuario_id?`. A migração que cria a tabela insere 24 →
  1500, 48 → 2000, 72 → 2500 (RF-LP-02); o Super Admin altera na 010.

**Variáveis de ambiente:** `LANDING_DOMINIO_BASE` (produção `lp.cronn.dev`, local
`lp.localhost`), `LANDING_URL_PROTOCOLO` (padrão `https`; local `http`),
`LANDING_URL_PORTA` (opcional; local `3333`), `LANDING_PREVIA_VALIDADE_SEGUNDOS`,
`LANDING_AVISO_ANTECEDENCIA_MS`, `LANDING_RENOVACAO_JANELA_DIAS`, `LANDING_RETENCAO_DIAS`,
`LANDING_VARREDURA_MS`, `LANDING_MAXIMO_POR_ORGANIZACAO`, `LIMITE_LANDING_IMAGENS_POR_MINUTO`,
`LIMITE_LANDING_PUBLICA_POR_MINUTO`, `IMAGEM_TAMANHO_MAXIMO_BYTES`
(padrão 5 242 880), `IMAGEM_DIMENSAO_MAXIMA_PIXELS` (padrão 4000). O bucket (`S3_BUCKET`) e as
credenciais `S3_*` vêm da 001 (adaptador `ArmazenamentoS3`, RustFS no ambiente local).

**Eventos, notificações e auditoria:** notificação `landing.perto_de_vencer`; auditoria
`landing.publicada`, `landing.renovada`, `landing.excluida`, `landing.retirada` (com
usuário, organização, IP, valor e prazo). Sem webhook de saída para landing (RF-API-04 não
lista).

### Integrações externas

- **Armazenamento S3** pela porta `ArmazenamentoObjetos` da 001 (bucket privado; leitura
  pela API, sem URL pública nem pré-assinada para o visitante). Testes de integração com o
  contêiner S3 escolhido na 001.
- **Biblioteca de imagem:** `sharp` 0.35.6 (versão do guia `minio.md`), fixada, sem
  `latest`.

## Dependências

- **001:** config, erros, `ArmazenamentoObjetos`, `Idempotency-Key`, limitador, auditoria,
  Redis, BullMQ, relógio, UUID v7, `GerenciadorTransacao` (com `aposConfirmar`), OpenAPI.
- **002:** sessão, e-mail confirmado e cadastro completo.
- **003:** organização ativa, `@ExigePermissao`, `CriarNotificacao`, situação da
  organização.
- **004:** cobrança direta na carteira com referência única e `CARTEIRA_SALDO_INSUFICIENTE`.
- **010:** rotas de plataforma que usam `DefinirPrecoLanding` e `RetirarLanding`.
- **Dependências novas:** `sharp` 0.35.6; `@types/multer` (desenvolvimento) para tipar o
  `FileInterceptor` do `@nestjs/platform-express`, que já traz o `multer`.

## Decisões técnicas (ADRs)

### ADR-001 — Renderização no servidor por middleware de host, sem motor de template (atende: RF25 a RF29)
- **Contexto:** DP-14 manda a API renderizar pelo `Host`; o conteúdo é não confiável.
- **Decisão:** um middleware registrado antes de sessão, CORS, guarda de `Origin` e rotas
  `/v1` atende o host das landings; o HTML vem de funções de modelo em TypeScript que só
  aceitam texto já escapado por uma função única.
- **Motivo:** isola o host das landings do resto da API e evita dependência de motor de
  template. Descartado: `@Controller({ host })` (o domínio base vem de configuração e o
  decorador é estático) e Handlebars/EJS (dependência e escape configurável por engano).
- **Consequências:** três modelos mantidos em código; mudanças visuais exigem deploy.

### ADR-002 — Prévia por token temporário no domínio das landings (atende: RF12, RF29)
- **Contexto:** a prévia mostra conteúdo não confiável e não pode rodar no domínio do app.
- **Decisão:** `POST /previa` gera token aleatório (32 bytes) guardado no Redis com TTL;
  a prévia abre em `<slug>.<dominio>/?previa=<token>`, com `frame-ancestors` liberado só
  para a `APP_URL` e `noindex`.
- **Motivo:** um único renderizador, sem cookie, sem conteúdo do cliente no domínio do app.
  Descartado: renderizar a prévia no app (dois renderizadores divergentes) e servir a prévia
  em `/v1` (conteúdo do cliente no domínio da API).
- **Consequências:** prévia depende do slug já existir (ele nasce na criação).

### ADR-003 — `sharp` sozinho para tipo real, dimensões e regravação (atende: RF09)
- **Contexto:** o guia propõe `file-type` + `sharp`. O `file-type` 22 é só ESM e a API é
  CommonJS com Jest (DP-18).
- **Decisão:** usar só o `sharp` 0.35.6: decodificação estrita (`failOn: 'warning'`,
  `limitInputPixels` = 4000 × 4000, `autoOrient`), formato detectado pelo conteúdo
  (`jpeg`, `png` ou `webp`; qualquer outro, inclusive SVG, GIF e HEIF, é recusado),
  conferência de largura e altura, e regravação em WebP qualidade 85 sem metadados (primeiro
  quadro, se animada).
- **Motivo:** o libvips identifica o formato pelos bytes; uma dependência a menos e sem
  problema de ESM no Jest. Descartado: `file-type` (ESM-only), `jimp` (lento, sem
  regravação estrita) e guardar o original (contraria RF-LP-06).
- **Consequências:** binário nativo na imagem Docker; build e execução na mesma plataforma.

### ADR-004 — Conteúdo em `jsonb` validado pelo domínio (atende: RF02, RF03)
- **Contexto:** cinco seções com dezenas de campos, editadas por seção.
- **Decisão:** coluna `dados` em `jsonb` com `versaoDados`, validada pelo esquema de domínio
  em toda leitura e escrita; nenhuma consulta filtra por campo interno.
- **Motivo:** evita dezenas de colunas e migrações a cada ajuste de formulário. Descartado:
  uma coluna por campo e tabelas por seção.
- **Consequências:** consultas por campo do conteúdo não são suportadas (não há requisito).

### ADR-005 — Preços em tabela com os valores do PRD inseridos pela migração (atende: RF06, RF13, RF17)
- **Contexto:** RF-LP-02 dá os valores e RF-ADM-01 manda o Super Admin configurá-los.
- **Decisão:** tabela `precos_landing` com as três linhas inseridas na migração; o preço
  cobrado é gravado na publicação.
- **Motivo:** valor do requisito, não inventado; editável sem deploy; nenhum preço fixo no
  código. Descartado: variável de ambiente (exigiria reinício para mudar preço).
- **Consequências:** o `seed:local` não precisa inserir preços de landing.

### ADR-006 — Cobrança direta da 004 na mesma transação, referência pela publicação (atende: RF13, RF14, RF16, RF18)
- **Contexto:** a skill da carteira propunha reserva + captura; a 004 oferece cobrança
  direta.
- **Decisão:** uma cobrança direta por publicação ou renovação, com referência
  `LANDING_PUBLICACAO` + id da publicação, dentro da transação que muda a landing.
- **Motivo:** cobrança e publicação atômicas; restrição única impede cobrança dupla.
  Descartado: reserva + captura (dois lançamentos para um efeito imediato) e cobrar antes
  e publicar depois.
- **Consequências:** nenhuma.

### ADR-007 — Exclusão só fora do ar; retirada pela plataforma sem reembolso (atende: RF23, RF24)
- **Contexto:** excluir uma landing paga e no ar levanta a pergunta do reembolso, que o PRD
  não prevê (saldo sem devolução, RF-CAR-07).
- **Decisão:** o cliente só exclui `RASCUNHO` ou `VENCIDA`; a plataforma pode retirar uma
  landing por abuso (`RETIRADA`), sem reembolso automático; correção de valor, se houver,
  é ajuste manual da 010.
- **Motivo:** evita regra de dinheiro nova e dá à Cronn como tirar phishing do ar.
  Descartado: exclusão com reembolso proporcional.
- **Consequências:** o cliente que quer tirar a página antes do prazo espera o vencimento.

### ADR-008 — Upload multipart sem `@types/multer` (atende: RF09)
- **Decisão:** tipo local `ArquivoEnviado` (`buffer`, `size`, `mimetype`, `originalname`); o campo `uso` validado com Zod no controlador e o multipart documentado com `@ApiBody`; o `PayloadTooLargeException` do multer vira `LANDING_IMAGEM_GRANDE_DEMAIS`.
- **Motivo:** sem dependência nova só por tipos. Descartado: instalar `@types/multer` (não autorizado).

### ADR-009 — Esquema Zod dos dados reaproveitado na leitura do `jsonb` (atende: RF02, RF03)
- **Decisão:** `dadosLandingEsquema` vive na apresentação e o repositório Prisma o usa para validar o `jsonb` lido, com `versao_dados`.
- **Motivo:** uma única fonte de verdade do formato. Descartado: esquema duplicado no domínio e na infraestrutura.

### ADR-010 — `ErroDominio` com lista de campos (atende: RF15)
- **Decisão:** `ErroDominio` ganhou `erros`, levado ao Problem Details; `LANDING_INCOMPLETA` lista os campos que faltam.
- **Motivo:** o app aponta cada campo pendente. Descartado: mensagem única com os campos no texto.

### ADR-011 — Status efetivo nas respostas e no filtro (atende: RF21)
- **Decisão:** `PUBLICADA` com `venceEm` passado aparece como `VENCIDA` antes do job; `vencidaEm` recebe o próprio `venceEm`.
- **Motivo:** a regra do RF21 vale na API sem depender do horário do job; retenção determinística. Descartado: esperar a varredura para mudar o status visível.

### ADR-012 — Efeitos fora da transação (atende: RF09 a RF24)
- **Decisão:** auditoria na transação; jobs e remoção de objetos no S3 em `aposConfirmar` (falha só no log); upload grava no S3 antes do banco e remove o objeto se a transação falhar; um logo novo remove os anteriores.
- **Motivo:** nenhum job ou objeto apagado por transação desfeita. Descartado: S3 dentro da transação (não é transacional).

### ADR-013 — Limite de landings por organização sem lock (atende: RF01)
- **Decisão:** contagem na transação, sem `FOR UPDATE`; uma corrida pode passar o limite em 1.
- **Motivo:** limite de uso, não financeiro. Descartado: bloquear a organização a cada criação.

### ADR-014 — Prévia e host público recusam landing retirada, apagada ou de organização bloqueada (atende: RF12, RF24, RF28)
- **Decisão:** mesmo com token válido; organização não encontrada conta como bloqueada.
- **Motivo:** na dúvida, não serve. Descartado: confiar só no token.

### ADR-015 — Cabeçalhos e cache do middleware de host (atende: RF25 a RF28)
- **Decisão:** sem `X-Powered-By`; `Cross-Origin-Resource-Policy: same-origin`; HSTS só em produção; cache `max-age=60` (HTML/CSS) e `300` (imagens), `no-store` na prévia e fora de 200; erro interno ou do limitador vira 503 com a página genérica sem CSS nem script; log só com slug e caminho.
- **Motivo:** conteúdo do cliente com cache curto e sem vazar o token. Descartado: cache longo (retirada demoraria a sair do ar).

### ADR-016 — Aviso de vencimento para o publicador e os Admins (atende: RF20)
- **Decisão:** os dois envios usam a chave `landing.perto_de_vencer:landing:<id>:<venceEmMs>`; Admins pela permissão `equipe:gerenciar`.
- **Motivo:** quem publicou e quem gerencia ficam sabendo, sem aviso repetido. Descartado: só o publicador.

### ADR-017 — Exclusão idempotente e preço removível (atende: RF23, RF06)
- **Decisão:** excluir `APAGADA` responde 204 sem auditoria; `APAGADA` sai da listagem padrão, mas o `Obter` devolve o registro (nome mantido, `dados` e `slug` zerados); slug automático tenta até 50 candidatos; `DefinirPrecoLanding` aceita `null` (auditoria `landings.preco_definido`); erros do sharp mapeados para dimensões, tipo ou imagem corrompida. Migração `20261207200000_landings` gerada sem banco; integração escrita e não executada (Docker parado).
- **Motivo:** repetir uma exclusão não falha; a 010 consegue tirar um prazo de venda. Descartado: erro 404 na segunda exclusão.

## Riscos e trade-offs

- Phishing ou conteúdo abusivo no domínio da Cronn → domínio isolado, sem script, CSP
  estrita, `noindex` na prévia, retirada pela plataforma (RF24), auditoria.
- Safari pode não resolver `*.localhost` → no ambiente local usar Chrome ou Firefox, ou
  `curl -H "Host: <slug>.lp.localhost"`.
- Cache de 60 s na página publicada pode mostrar a página até 60 s depois do vencimento num
  proxy com cache → aceito; a API para de servir na hora.
- `sharp` com binário nativo → imagem Docker construída na mesma plataforma de execução.
- Landing vencida há mais de 7 dias não pode ser republicada e segura o slug até a limpeza
  → o cliente pode excluí-la para liberar o slug.

## Critérios de aceitação

- [ ] (RF01) `POST /v1/landings` com e-mail não confirmado responde 403
      `IDENTIDADE_EMAIL_NAO_CONFIRMADO`; confirmado, cria `RASCUNHO` com slug derivado do
      nome da empresa e sufixo numérico se já existir.
- [ ] (RF02) Campo desconhecido em qualquer seção responde 400 com `erros`; texto acima do
      limite também.
- [ ] (RF03) `PATCH` só com `contato` mantém `empresa` como estava e devolve `pendencias`.
- [ ] (RF04, RF05) `admin`, `ab`, `xn--abc` e `-abc` são recusados; slug já usado responde
      409; depois da primeira publicação, troca de slug responde 422.
- [ ] (RF06) `GET /v1/landings/precos` devolve 1500, 2000 e 2500 centavos depois da
      migração.
- [ ] (RF07) Textos padrão contêm o nome da empresa e não alteram `dados`.
- [ ] (RF09) PNG renomeado para `.jpg` é aceito e gravado como WebP; SVG, HTML com extensão
      `.png`, GIF, arquivo vazio, JPEG truncado, 6 MB e 4001 × 10 px são recusados; a saída
      de um JPEG com EXIF de GPS não tem metadados.
- [ ] (RF10, RF11) Sétima imagem de galeria responde `LANDING_IMAGEM_LIMITE`; remover a
      imagem apaga o objeto no S3 (integração com o contêiner S3).
- [ ] (RF12, RF29) A URL da prévia renderiza um `RASCUNHO` com `X-Robots-Tag: noindex,
      nofollow`; depois do TTL, responde 404.
- [ ] (RF13, RF14) Publicar com saldo cria um lançamento de cobrança de 1500 centavos, uma
      publicação, status `PUBLICADA` e `venceEm` = agora + 24 h (relógio falso); repetir com
      a mesma `Idempotency-Key` devolve a mesma resposta e não cria segundo lançamento.
- [ ] (RF15) Publicar sem `institucional.servicos` responde 422 `LANDING_INCOMPLETA` com o
      campo em `erros`.
- [ ] (RF16) Sem saldo, responde 422 `CARTEIRA_SALDO_INSUFICIENTE` e a landing continua
      `RASCUNHO` (integração).
- [ ] (RF17) Com o preço de 48 h removido da tabela, publicar 48 h responde
      `LANDING_PRECO_INDISPONIVEL`.
- [ ] (RF18) Renovar 48 h uma landing publicada que vence em 10 h deixa `venceEm` = vencimento
      atual + 48 h; renovar uma vencida há 2 dias deixa `venceEm` = agora + 48 h.
- [ ] (RF19) Renovar uma vencida há 8 dias responde `LANDING_RENOVACAO_FORA_DO_PRAZO` sem
      lançamento.
- [ ] (RF20) O job de aviso cria uma notificação; executado duas vezes, continua uma; depois
      de renovar, o aviso do vencimento antigo não gera notificação.
- [ ] (RF21) Com o relógio depois de `venceEm`, o host da landing responde 404 mesmo antes do
      job; o job muda o status para `VENCIDA`.
- [ ] (RF22) `ApagarLandingsVencidas` com landing vencida há 31 dias apaga imagens no S3,
      zera `dados` e `slug`, marca `APAGADA` e mantém `landing_publicacoes`.
- [ ] (RF23) Excluir landing `PUBLICADA` responde 409 `LANDING_NAO_PODE_EXCLUIR`.
- [ ] (RF24) `RetirarLanding` muda para `RETIRADA`, o host responde 404 na hora e a
      renovação responde `LANDING_RENOVACAO_NAO_PERMITIDA`.
- [ ] (RF25) Requisição com `Host: atlas.lp.localhost:3333` para `/` devolve HTML; para
      `/v1/sessao` devolve 404 (não chega às rotas da API); `/privacidade`, `/termos`,
      `/estilo.css` e `/imagens/<id>.webp` respondem.
- [ ] (RF26) Conteúdo `<script>alert(1)</script>` em `sobre` aparece escapado
      (`&lt;script&gt;`) e o HTML não contém nenhuma tag `<script`; site `javascript:alert(1)`
      é recusado na gravação.
- [ ] (RF27) A resposta tem a CSP exata do RF27, `nosniff`, `no-referrer` e nenhum
      `Set-Cookie`, mesmo com cookie `wabazsms_sessao` na requisição.
- [ ] (RF28) Slug inexistente, landing de organização bloqueada e `POST /` respondem a
      página genérica com 404 ou 405.

## Plano de implementação

1. Variáveis `LANDING_*` e `IMAGEM_*` no esquema Zod e no `.env.example`.
2. `prisma/schema/landings.prisma` com as quatro tabelas, enums e a inserção dos preços.
3. Domínio: `Landing`, `PublicacaoLanding`, `SlugLanding`, `PrazoLanding`, `CorHex`,
   `DadosLanding` (esquemas por seção), pendências, textos legais, `LandingErros`; testes
   (100%).
4. Repositórios Prisma; testes de integração.
5. Casos de uso de criação, edição, slug, modelos, preços e textos legais; controlador e
   OpenAPI; testes.
6. `SharpProcessadorImagem` com arquivos de exemplo em `test/fixtures/imagens`; upload e
   remoção com `ArmazenamentoObjetos`; testes unitários e de integração com o S3 local.
7. Renderizador (escape, três modelos, CSS por estilo e cor) com testes de escape e de
   cabeçalhos.
8. `LandingHostMiddleware` e `ResolverLandingPublica` registrados antes das rotas `/v1`;
   testes e2e com `Host` de landing.
9. Prévia com token no Redis; testes.
10. Publicação e renovação com cobrança direta da 004 e `Idempotency-Key`; testes de
    integração de atomicidade e idempotência.
11. Fila `landings`: retirada, aviso, varredura e limpeza; testes com Redis real.
12. Exclusão e `RetirarLanding`; auditoria e notificações; `pnpm check` e
    `pnpm test:integration`.

## Skills relacionadas

- `.agents/skills/landing-verificacao/` — regras da landing (as questões em aberto dela
  foram resolvidas pelas DP-05, DP-10, DP-14 e DP-22 e pelas ADRs desta spec).
- `.agents/skills/seguranca/` — conteúdo não confiável, CSP, cookie, validação.
- `.agents/skills/carteira-financeiro/` — cobrança atômica e idempotente.
- `.agents/skills/filas-tarefas/` — jobs atrasados, `jobId`, agendadores.
- `.agents/skills/arquitetura/`, `.agents/skills/database/`, `.agents/skills/logs-erros/`,
  `.agents/skills/convencoes/`.
- `.agents/skills/tecnologias/nestjs/`, `tecnologias/prisma/`, `tecnologias/bullmq/`,
  `tecnologias/redis/`, `tecnologias/jest/`, `tecnologias/testcontainers/`,
  `tecnologias/docker/` (binário do `sharp`).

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
