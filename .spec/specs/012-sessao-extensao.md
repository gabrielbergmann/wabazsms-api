# Spec 012 — Sessão e leitura de códigos para a extensão de navegador

> Spec de feature (Spec-Driven Development). Descreve o **o quê** e o **porquê** antes do
> código. Deriva do PRD do produto (`../wabazsms-docs/prd.md`), do PRD técnico
> (`.spec/prd.md`) e das specs 002 (identidade), 003 (organizações) e 006 (pedidos). É a
> **primeira de três specs** da extensão de navegador: a 010 do `wabazsms-app` (página de
> autorização) e a 001 do `wabazsms-extensao` (a extensão) dependem desta.
> Respostas do Gabriel em 14/12/2026, já aplicadas: a extensão preenche o código na página da
> Meta e também copia e avisa; o acesso é por login no app, numa sessão só para a extensão,
> com atenção especial à segurança; spec antes do código.
> A extensão é escopo novo: nenhum dos PRDs a menciona ainda.

| Campo | Valor |
|-------|-------|
| ID | 012 |
| Slug | `sessao-extensao` |
| Status | Concluída |
| Criada em | 2026-12-14 |
| Atualizada em | 2026-12-15 |
| Responsável | Gabriel |

## Objetivo

Permitir que a extensão de navegador do WabazSMS, autorizada pelo cliente dentro do app, leia
os números com pedido aberto e os códigos recebidos deles, sem receber a senha do cliente e
sem poder comprar, cancelar ou ver dinheiro.

## Contexto

Quem conecta a conta da Meta pelo Facebook tem o número vinculado automaticamente (spec 007).
Quem não quer conectar compra o número, digita-o na Meta e hoje copia o código do app à mão. A
extensão encurta esse último passo. Ela não fala com a API da Meta: só ajuda a preencher.

O que já existe e muda esta spec:

- A sessão do app é um token opaco em cookie `HttpOnly`, guardado no Redis só como hash
  (`sessao:<hash>`), com índice por usuário. A entidade **não tem tipo**: hoje qualquer token
  válido é uma sessão do app.
- A `SessaoGuarda` é global e recusa `Authorization: Bearer` em toda rota que não seja pública
  ou da API pública. A `PermissaoGuarda`, também global, roda logo depois e precisa do
  contexto já preenchido.
- Redefinir a senha, ativar o 2FA, bloquear o usuário e desativar, remover ou mudar o perfil
  de um membro já encerram as sessões do usuário pelo índice (RF-AUT-12).
- O CORS aceita só a origem do app. A extensão chama a API pelo service worker, com permissão
  de host, e não depende do CORS.
- `pedidos:ler` é de Admin, Operador e Financeiro, sem exigir 2FA.

## Escopo

**Dentro do escopo**
- Tipo de sessão (`APP` ou `EXTENSAO`) e separação estrita entre os dois.
- Autorização em duas etapas: código de uso único com PKCE, trocado pelo token da extensão.
- Lista de extensões aceitas por variável de ambiente.
- Rota só de leitura com os pedidos abertos e os códigos.
- Desconexão pela própria extensão e pela lista de sessões do app.
- Auditoria, limite de requisições, erros e OpenAPI interno.

**Fora do escopo**
- Comprar, cancelar, pedir novo SMS ou ver carteira pela extensão.
- Uso da chave de API pública (spec 009) pela extensão.
- Envio em tempo real (SSE ou push) para a extensão (ADR-005).
- Renovação do token sem nova autorização (não há refresh token).
- Receber qualquer dado lido na página da Meta.
- Mudança nos PRDs.

## Histórias de usuário

- **HU01** — Como cliente, quero conectar a extensão pelo login que já uso no app, para não
  digitar minha senha dentro da extensão.
- **HU02** — Como cliente, quero que a extensão veja o código assim que ele chegar, para
  terminar o cadastro na Meta sem trocar de aba.
- **HU03** — Como cliente, quero ver a extensão na minha lista de sessões e encerrá-la, para
  cortar o acesso de um computador que não uso mais.
- **HU04** — Como responsável pela plataforma, quero que o acesso da extensão seja mínimo e
  registrado, para que um vazamento não permita gastar saldo nem agir pelo cliente.

## Atores / Personas

| Ator | Papel nesta feature |
|------|---------------------|
| Admin, Operador, Financeiro | Autorizam a extensão (têm `pedidos:ler`). |
| App `wabazsms-app` (spec 010) | Mostra a tela de autorização e pede o código. |
| Extensão `wabazsms-extensao` (spec 001) | Troca o código pelo token e lê os pedidos. |

## Requisitos Funcionais (EARS)

Autorização

- **RF01** (HU01) — QUANDO um usuário com sessão do app, conta verificada e permissão
  `pedidos:ler` pedir a autorização de uma extensão aceita, o sistema DEVE criar um código
  aleatório de 256 bits, guardar só o hash dele por 60 segundos, junto do usuário, da
  organização ativa, da extensão e do desafio PKCE, e devolver o endereço de retorno
  `https://<id da extensão>.chromiumapp.org/conectar` com `codigo` e `estado`. (ADR-001)
  _(evento)_
- **RF02** (HU04) — SE o id da extensão não estiver em `EXTENSAO_IDS`, ENTÃO o sistema DEVE
  responder `EXTENSAO_NAO_RECONHECIDA` e não criar código; com a lista vazia, nenhuma extensão
  é aceita. O endereço de retorno é sempre montado pela API, nunca recebido. (ADR-002)
  _(indesejado)_
- **RF03** (HU01) — QUANDO a extensão enviar o código, o verificador PKCE e o id dela, o
  sistema DEVE consumir o código numa operação atômica, conferir o id e o desafio (`S256`) e
  criar uma sessão do tipo `EXTENSAO` para o usuário e a organização gravados no código, com a
  mesma situação de segundo fator da sessão que autorizou, devolvendo o token uma única vez.
  _(evento)_
- **RF04** (HU04) — SE o código não existir, estiver vencido, já tiver sido usado, for de outra
  extensão ou o verificador não bater, ENTÃO o sistema DEVE responder
  `EXTENSAO_AUTORIZACAO_INVALIDA`, com o mesmo texto em todos os casos, e o código DEVE ficar
  inutilizado. _(indesejado)_
- **RF05** (HU04) — SE, entre a autorização e a troca, o usuário for bloqueado, perder
  `pedidos:ler` na organização ou a sessão do app que autorizou terminar (saída, redefinição de
  senha, ativação do 2FA, "encerrar outras"), ENTÃO o sistema DEVE recusar a troca com
  `EXTENSAO_AUTORIZACAO_INVALIDA`. _(indesejado)_

Sessão da extensão

- **RF06** (HU04) — O sistema DEVE aceitar token do tipo `EXTENSAO` só em
  `Authorization: Bearer` e só nas rotas da política `EXTENSAO`, e DEVE recusar com
  `IDENTIDADE_NAO_AUTENTICADO` (401) tanto o token da extensão enviado como cookie quanto o
  token do app enviado numa rota da extensão. (ADR-003) _(ubíquo)_
- **RF07** (HU03) — A sessão da extensão DEVE durar no máximo `SESSAO_DURACAO_SEGUNDOS` (7
  dias) e vencer após `SESSAO_INATIVIDADE_SEGUNDOS` (24 horas) sem uso, como a do app.
  _(ubíquo)_
- **RF08** (HU03) — QUANDO ocorrer qualquer ação que hoje encerra as sessões do usuário
  (redefinir a senha, ativar o 2FA, bloqueio do usuário, desativação ou remoção do membro,
  "encerrar outras"), o sistema DEVE encerrar também as sessões da extensão. A mudança de perfil
  do membro não encerra sessões: a permissão é conferida a cada leitura (RF14). _(evento)_
- **RF09** (HU03) — O sistema DEVE listar as sessões da extensão em `GET /v1/sessoes` com
  `tipo: 'EXTENSAO'` e permitir encerrá-las em `DELETE /v1/sessoes/{id}`. Sessão gravada antes
  desta spec, sem tipo, DEVE ser lida como `APP`. _(ubíquo)_
- **RF10** (HU03) — QUANDO a extensão pedir a desconexão, o sistema DEVE encerrar só a sessão
  do token usado. _(evento)_
- **RF11** (HU01) — QUANDO o usuário sair do app, o sistema DEVE manter a sessão da extensão.
  (ADR-004) _(evento)_

Leitura

- **RF12** (HU02) — QUANDO a extensão pedir os pedidos, o sistema DEVE devolver os da
  organização da sessão em `AGUARDANDO_CODIGO` ou `CODIGO_RECEBIDO`, do mais novo para o mais
  antigo, no máximo 50, só com id, número, status, código, momento do código e fim da janela.
  _(evento)_
- **RF13** (HU04) — A resposta do RF12 NÃO DEVE conter preço, nível, autor, texto do SMS,
  provedor nem dado de outra organização. _(ubíquo)_
- **RF14** (HU04) — SE o usuário não tiver mais `pedidos:ler` na organização da sessão, ENTÃO o
  sistema DEVE recusar a leitura com o erro de permissão já existente (403). _(indesejado)_

Controle

- **RF15** (HU04) — QUANDO uma extensão for conectada ou se desconectar pelo RF10, o sistema
  DEVE registrar na auditoria `extensao.conectada` ou `extensao.desconectada`, com usuário,
  organização, sessão, IP e id da extensão, sem token nem código. _(evento)_
- **RF16** (HU04) — SE as chamadas passarem do limite, ENTÃO o sistema DEVE responder
  `LIMITE_REQUISICOES_EXCEDIDO` com `Retry-After`: a troca usa o limite `autenticacao`, por IP;
  a leitura e a desconexão usam o limite novo `extensao`, por sessão. _(indesejado)_

## Requisitos Não-Funcionais

- **RNF01** — Token e código de autorização têm 256 bits aleatórios e só o hash SHA-256 fica
  no Redis (teste que lê as chaves gravadas).
- **RNF02** — Token, código de autorização, verificador, endereço de retorno e código do SMS
  não aparecem em log, auditoria nem erro (teste que captura o log do fluxo completo).
- **RNF03** — As respostas da troca e da leitura levam `Cache-Control: no-store`.
- **RNF04** — `GET /v1/extensao/pedidos` responde em até 200 ms no percentil 95, com 50 pedidos,
  no ambiente local de teste.
- **RNF05** — Duas trocas simultâneas do mesmo código criam no máximo uma sessão (teste de
  integração com Redis real).
- **RNF06** — Cobertura de pelo menos 80% nos arquivos tocados e de 100% nas decisões de
  aceitar ou recusar token e código.

## Design técnico

- **Módulo novo `extensao`**: autorização, troca, leitura e desconexão. Usa, por contrato, a
  criação, a validação e o encerramento de sessão do módulo `identidade` e a leitura de pedidos
  do módulo `pedidos`.
- **`identidade`**: a entidade de sessão ganha `tipo`. O repositório e o índice por usuário
  continuam os mesmos, o que dá o RF08 sem código novo em cada ação. Quem valida informa o tipo
  esperado.
- **Política de acesso `EXTENSAO`**: tratada dentro da `SessaoGuarda` global. Uma guarda de rota
  rodaria depois da `PermissaoGuarda`, que falharia por falta de contexto.
  O decorador de permissão atual fixa a política `PERMISSAO`; a leitura da extensão precisa
  declarar `EXTENSAO` e a permissão juntas.
- **`GuardaOrigem`**: isenta a política `EXTENSAO`, como já faz com `CHAVE_API`. Não há cookie
  para forjar nessas rotas. A criação do código continua protegida, porque usa o cookie.
- **Código de autorização**: chave própria no Redis (`extensao:autorizacao:<hash>`), validade de
  60 segundos, lida e apagada na mesma operação.
- **CORS**: não muda. Nenhuma origem `chrome-extension://` é liberada.

Fluxo:

1. A extensão cria `estado` e o par PKCE, e abre a página de autorização do app.
2. O cliente, já com sessão e 2FA conforme as regras do app, autoriza.
3. O app pede o código (RF01) e navega para o endereço devolvido.
4. O navegador entrega esse endereço à extensão, que confere o `estado` e troca o código (RF03).
5. A extensão lê os pedidos (RF12) até desconectar, vencer ou ser encerrada.

### Contratos (API / dados)

| Rota | Política | Entrada | Saída |
|------|----------|---------|-------|
| `POST /v1/extensao/autorizacoes` | `PERMISSAO` `pedidos:ler` (cookie) | `{ extensaoId, desafio, estado }` | 201 `{ enderecoRetorno, expiraEm }` |
| `POST /v1/extensao/sessoes` | `PUBLICA` | `{ extensaoId, codigo, verificador }` | 201 `{ token, expiraEm, usuario: { nome }, organizacao: { nome } }` |
| `GET /v1/extensao/pedidos` | `EXTENSAO` + `pedidos:ler` | — | 200 `{ itens: [{ id, numeroTelefone, status, codigoRecebido, codigoRecebidoEm, janelaExpiraEm }] }` |
| `DELETE /v1/extensao/sessao` | `EXTENSAO` | — | 204 |

Validação de entrada: `extensaoId` com 32 letras de `a` a `p`; `desafio` com 43 caracteres
base64url; `verificador` com 43 a 128 caracteres do conjunto do PKCE; `estado` com 22 a 128
caracteres base64url. Só o método `S256` existe.

`SessaoResumo` ganha `tipo: 'APP' | 'EXTENSAO'`.

| Erro | HTTP | Quando |
|------|------|--------|
| `EXTENSAO_NAO_RECONHECIDA` | 403 | Id fora de `EXTENSAO_IDS` (RF02) |
| `EXTENSAO_AUTORIZACAO_INVALIDA` | 400 | Código ou verificador recusado (RF04, RF05) |
| `IDENTIDADE_NAO_AUTENTICADO` | 401 | Token ausente, vencido, encerrado ou do tipo errado |
| `LIMITE_REQUISICOES_EXCEDIDO` | 429 | Limite estourado (RF16) |

Variáveis de ambiente novas:

| Variável | Padrão | Uso |
|----------|--------|-----|
| `EXTENSAO_IDS` | vazio (recurso desligado) | Ids aceitos, separados por vírgula. Cada loja pode dar um id diferente. |
| `LIMITE_EXTENSAO_POR_MINUTO` | 60 | Limite `extensao`, por sessão. |

Banco de dados: nenhuma tabela nem migração. A sessão e o código ficam no Redis.

### Integrações externas

Nenhuma. A Meta e as lojas de extensão não são chamadas pela API.

## Dependências

- Specs 002, 003 e 006, já implementadas.
- O id de produção só existe depois de a extensão ser cadastrada na loja (spec 001 da
  extensão). Até lá, `EXTENSAO_IDS` de produção fica vazio.
- Nenhuma biblioteca nova.

## Decisões técnicas (ADRs)

### ADR-001 — Código de uso único com PKCE, sem senha na extensão (atende: RF01, RF03, RF04)
- **Contexto:** a extensão roda no computador do cliente e não guarda segredo próprio.
- **Decisão:** o login acontece no app; a extensão recebe um código de 60 segundos, ligado a um
  desafio PKCE, e o troca pelo token.
- **Motivo:** a senha e o 2FA nunca passam pela extensão, e quem interceptar só o código não
  consegue usá-lo. Descartado: login dentro da extensão (senha exposta e 2FA, Turnstile e Google
  refeitos); token direto na URL de retorno (fica em histórico); aproveitar o cookie do app (a
  extensão ganharia tudo o que o cliente pode fazer); chave de API pública (longa, criada à mão
  e com outro propósito).
- **Consequências:** uma tela a mais no app e uma chave de curta duração no Redis.

### ADR-002 — Extensões aceitas em lista fixa (atende: RF02)
- **Contexto:** o retorno vai para um endereço que contém o id da extensão.
- **Decisão:** ids em `EXTENSAO_IDS`; a API monta o endereço.
- **Motivo:** impede que outra extensão ou site receba o código. Descartado: aceitar o endereço
  enviado por quem chama (redirecionamento aberto).
- **Consequências:** publicar em outra loja com id diferente exige mudar a variável.

### ADR-003 — Tipo na sessão, mesmo repositório e índice (atende: RF06, RF08, RF09)
- **Contexto:** todas as ações de segurança já encerram sessões pelo índice do usuário.
- **Decisão:** acrescentar `tipo` à sessão e exigir o tipo esperado na validação.
- **Motivo:** a extensão herda todos os encerramentos. Descartado: repositório separado (cada
  ação de segurança precisaria lembrar dele, e um esquecimento deixaria acesso aberto); JWT (não
  dá para encerrar na hora).
- **Consequências:** a conferência do tipo vira ponto crítico, com cobertura de 100% (RNF06).

### ADR-004 — Sair do app não desconecta a extensão (atende: RF11)
- **Contexto:** o Gabriel pediu uma sessão só para a extensão.
- **Decisão:** as duas sessões são independentes. A extensão sai pelo botão dela, pela lista de
  sessões, por vencimento ou ao fechar o navegador (spec 001 da extensão).
- **Motivo:** é o que uma sessão própria significa, e o acesso dela é só de leitura. Descartado:
  encerrar junto (o cliente sairia do app e perderia o preenchimento sem entender).
- **Consequências:** num computador dividido, é preciso desconectar as duas. A tela de
  autorização avisa (spec 010 do app).

### ADR-005 — Consulta curta em vez de SSE (atende: RF12)
- **Contexto:** o Chrome desliga o service worker da extensão após 30 segundos parado e encerra
  `fetch` cuja resposta demora mais de 30 segundos.
- **Decisão:** a extensão consulta de tempos em tempos e a API responde na hora.
- **Motivo:** funciona com o ciclo de vida da extensão. Descartado: reutilizar `GET /v1/eventos`
  (só aceita cookie e traz eventos que a extensão não pode ver).
- **Consequências:** atraso de até cerca de 5 segundos e um limite próprio de requisições.

## Riscos e trade-offs

- Token do app aceito na extensão, ou o contrário → tipo obrigatório na validação e testes
  cruzados em todas as combinações (RF06).
- Código autorizado que sobreviveria a uma redefinição de senha feita nos 60 segundos seguintes →
  a troca exige que a sessão do app que autorizou ainda exista (RF05).
- Voltar a API para uma versão anterior a esta spec → a versão antiga ignora o tipo e leria uma
  sessão da extensão como do app, se o token fosse posto no cookie. Antes de voltar, apagar as
  sessões da extensão ou aguardar o vencimento.
- Programa malicioso no computador do cliente lê a memória do navegador → não há como impedir; o
  estrago se limita a ler códigos de pedidos abertos por até 7 dias, e dá para encerrar.
- Financeiro também pode autorizar, porque já vê os códigos no app → mantém a regra atual de
  `pedidos:ler`.
- O token some ao fechar o navegador, mas a sessão continua na lista até 24 horas sem uso →
  aparece com o tipo e pode ser encerrada.

## Critérios de aceitação

- [x] (RF01) Pedido válido DEVE devolver endereço em `chromiumapp.org` com `codigo` e o mesmo
  `estado`, e o Redis DEVE ter só o hash, com validade de até 60 s.
- [x] (RF01) Sem sessão DEVE dar 401; sem `pedidos:ler`, 403; com `Origin` diferente do app,
  `SEGURANCA_ORIGEM_NAO_PERMITIDA`.
- [x] (RF02) Id fora da lista, ou lista vazia, DEVE dar `EXTENSAO_NAO_RECONHECIDA` sem gravar
  nada.
- [x] (RF03) Código e verificador certos DEVEM criar sessão `EXTENSAO` na organização gravada,
  mesmo que o cliente tenha trocado de organização no app depois de autorizar.
- [x] (RF04) Código repetido, vencido (61 s), de outra extensão ou com verificador errado DEVE
  dar o mesmo erro; depois de um verificador errado, o certo também DEVE falhar.
- [x] (RF05) Usuário bloqueado, ou que saiu do app, entre as etapas NÃO DEVE receber token.
- [x] (RF06) Token da extensão no cookie DEVE dar 401 em `GET /v1/sessao`; como Bearer, 401 em
  `GET /v1/carteira` e em `POST /v1/pedidos`; token do app como Bearer DEVE dar 401 em
  `GET /v1/extensao/pedidos`.
- [x] (RF07) Sessão com 24 h e 1 s sem uso, ou 7 dias e 1 s de vida, DEVE dar 401.
- [x] (RF08) Cada ação do RF08 DEVE fazer a próxima leitura da extensão dar 401.
- [x] (RF09) `GET /v1/sessoes` DEVE trazer o tipo; sessão antiga sem tipo DEVE vir como `APP` e
  continuar funcionando.
- [x] (RF10) Desconectar DEVE encerrar só aquela sessão; a do app DEVE continuar.
- [x] (RF11) Sair do app NÃO DEVE encerrar a sessão da extensão.
- [x] (RF12) Pedido `CRIADO`, `CONCLUIDO`, `CANCELADO` ou `EXPIRADO` NÃO DEVE aparecer;
  `AGUARDANDO_CODIGO` DEVE vir com código nulo; `CODIGO_RECEBIDO`, com o código.
- [x] (RF13) O teste de contrato DEVE falhar se a resposta tiver campo além dos seis listados, e
  pedido de outra organização NÃO DEVE aparecer.
- [x] (RF14) Usuário que perdeu o acesso à organização NÃO DEVE receber pedidos dela.
- [x] (RF15) Conectar e desconectar DEVEM gravar um registro de auditoria cada.
- [x] (RF16) A chamada 61 em um minuto na mesma sessão DEVE dar 429 com `Retry-After`.
- [x] (RNF02) O log do fluxo completo NÃO DEVE conter nenhum dos valores secretos.
- [x] (RNF05) Duas trocas simultâneas DEVEM resultar em uma sessão e um erro.

## Plano de implementação

1. Tipo na sessão, com leitura das antigas como `APP`, e validação por tipo esperado.
2. Política `EXTENSAO` na `SessaoGuarda` e na `GuardaOrigem`, com os testes cruzados do RF06.
3. Variáveis de ambiente e limite `extensao`.
4. Módulo `extensao`: autorização e troca, com o código no Redis.
5. Leitura dos pedidos e desconexão.
6. `tipo` em `SessaoResumo`, auditoria, campos mascarados no log e OpenAPI.
7. Testes de integração com Redis e PostgreSQL reais e `pnpm check`.

## Skills relacionadas

- `.agents/skills/seguranca/` — token, hash, CSRF, limites e LGPD.
- `.agents/skills/autenticacao-organizacoes/` — sessão, permissões e organização ativa.
- `.agents/skills/arquitetura/` — módulo novo e contratos entre módulos.
- `.agents/skills/logs-erros/` — Problem Details e mascaramento.
- `.agents/skills/convencoes/` e `.agents/skills/tecnologias/` — nomes, NestJS, Redis e Jest.

## Perguntas em aberto

Nenhuma bloqueia a implementação desta spec.

- **E1 — Sair do app também deve desconectar a extensão?** A spec adota "não" (ADR-004). Se o
  Gabriel preferir "sim", muda só o RF11.
- **E2 — Ids de produção.** Dependem do cadastro nas lojas. Só bloqueiam a ativação.

## Checklist de autorrevisão da spec

- [x] Nenhum marcador de clarificação pendente.
- [x] Todo RF é observável, testável e usa um padrão EARS.
- [x] Todo RF rastreia a uma história de usuário; todo critério rastreia a um RF ou RNF.
- [x] "Fora do escopo" está preenchido.
- [x] RNF são mensuráveis (sem termos vagos).
- [x] Critérios de aceitação são verificáveis.
- [x] Toda ADR tem motivo e alternativas descartadas.
- [x] A spec não contém código de produção (descreve o quê/porquê, não o como).
- [x] Sem complexidade não justificada (sem "pode vir a precisar").
