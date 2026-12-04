---
name: api-publica-webhooks
description: >-
  API pública do wabazsms-api para integradores (como o WABAZ): rotas em /v1,
  documentação OpenAPI, chaves de API com escopos guardadas só em hash e mostradas uma
  vez, lista de IPs permitidos, Idempotency-Key obrigatório em chamadas que movimentam
  dinheiro, webhooks de saída assinados com HMAC-SHA256 com retentativa e registro de
  entregas, e versionamento sem quebra de contrato. Use ao mexer no módulo
  integracoes, em chave de API, escopo, rota v1, OpenAPI, idempotência ou webhook de
  saída. Não use para webhooks recebidos de provedores ou do Mercado Pago (skills
  provedores-roteamento e pagamentos-mercadopago).
---

# API pública e webhooks de saída

## Visão geral

Integradores compram números e recebem eventos de forma programática (HU08). O
contrato é público e consumido por sistemas que não controlamos: uma quebra derruba o
cliente. Por isso tudo é versionado, documentado no OpenAPI e idempotente.

## Regras (faça)

- **Rotas públicas sob `/v1`, documentadas no OpenAPI gerado pela API** (RF-API-01,
  ADR-010). O OpenAPI é também a fonte do cliente do app (Orval): todo esquema Zod de
  entrada e saída precisa aparecer nele, com exemplos e códigos de erro.
- **Versionamento sem quebra:** dentro de `/v1`, só mudanças compatíveis (campo novo
  opcional na entrada, campo novo na saída, evento novo). Remover ou renomear campo,
  mudar tipo, tornar campo obrigatório ou mudar semântica exige `/v2` e decisão do
  Gabriel. Códigos de erro (`codigo`) publicados nunca mudam.
- **Chave de API por organização, criada, listada e revogada só pelo Admin**
  (RF-API-02), com escopos e lista opcional de IPs. A lista de escopos parte dos
  exemplos do PRD (comprar números, ler pedidos, ler saldo); a lista final nasce na
  spec.

  ```typescript
  export type EscopoChaveApi = 'NUMEROS_COMPRAR' | 'PEDIDOS_LER' | 'CARTEIRA_LER'; // confirmar na spec

  @Post('v1/pedidos')
  @Escopos('NUMEROS_COMPRAR')
  criarPedido(/* ... */) {}
  ```

- **A chave é mostrada uma única vez e guardada só em hash** (RF-API-03). Gere com
  entropia alta (`randomBytes`), guarde um prefixo curto e não secreto para a pessoa
  identificar a chave na lista e localizar o registro, e o hash do segredo. Comparação
  de hash em tempo constante.

  ```typescript
  const prefixo = randomBytes(6).toString('base64url');
  const segredo = randomBytes(32).toString('base64url');
  await this.chaves.salvar(ChaveApi.criar({ organizacaoId, prefixo, hash: this.hasher.hash(segredo), escopos, ipsPermitidos }));
  return { chave: `${prefixo}.${segredo}` }; // única vez em que o valor sai
  ```

  Formato exibido da chave e cabeçalho de envio são definidos na spec; se não
  estiverem, pergunte.

- **Lista de IPs** confere o IP real do cliente (proxy confiável configurado, skill
  `seguranca`). IP fora da lista responde como não autorizado e vai para o log.
- **Requisição por chave carrega o contexto da organização dona da chave**: mesmos casos
  de uso do app, mesma regra de isolamento, auditoria com o id da chave (RF-AUD-01).
  Criação e revogação de chave também são auditadas.
- **Limite de requisições na API pública** por chave e por IP (RNF-06), com valores em
  configuração.
- **`Idempotency-Key` obrigatório em toda chamada que movimenta dinheiro** (RF-API-06).
  Sem o cabeçalho, responda erro de validação. A chave é guardada em
  `chaves_idempotencia` (única por organização e chave) com o hash da requisição e a
  resposta. Mesma chave e mesmo corpo devolvem a resposta guardada; mesma chave e corpo
  diferente é conflito. Tempo de guarda da chave: configuração + pergunta.

  ```typescript
  const existente = await this.idempotencia.buscar(organizacaoId, chave);
  if (existente) {
    if (existente.hashRequisicao !== hashRequisicao) throw IntegracoesErros.chaveIdempotenciaReutilizada();
    return existente.resposta;
  }
  ```

  A gravação da chave e a operação de dinheiro acontecem na mesma transação, para não
  sobrar chave sem operação nem operação sem chave.

- **Webhooks de saída cadastrados pelo Admin** (RF-API-04) com eventos de pedido
  (número obtido, código recebido, cancelado, expirado) e de carteira (recarga
  confirmada). O segredo de assinatura de cada URL é gerado por nós, mostrado ao Admin
  e guardado cifrado (precisamos dele para assinar).
- **Assinatura HMAC-SHA256** sobre o corpo exato enviado, com carimbo de tempo incluído
  no texto assinado para o integrador poder recusar reenvio. Nomes de cabeçalho e
  formato do texto assinado são contrato público: defina na spec e documente no
  OpenAPI.

  ```typescript
  const carimbo = Math.floor(agora.getTime() / 1000).toString();
  const corpo = JSON.stringify(evento);
  const assinatura = createHmac('sha256', segredo).update(`${carimbo}.${corpo}`).digest('hex');
  ```

- **Cada evento tem id próprio (UUID v7)** para o integrador descartar duplicatas; a
  entrega é "pelo menos uma vez".
- **Entrega por fila, com retentativa em intervalo crescente e registro de cada
  tentativa** (RF-API-05) em `entregas_webhook`: status HTTP, duração, erro e horário.
  Número máximo de tentativas e intervalos: configuração + pergunta. Ver skill
  `filas-tarefas`.
- **A URL de destino é validada** (HTTPS) e a chamada tem tempo limite curto. Recuse
  destino em rede interna para evitar SSRF.
- **O payload do webhook não carrega segredo nem dado pessoal além do necessário.** O
  código recebido vai no evento "código recebido", porque é o produto, mas nunca no log.

## Anti-padrões (não faça)

- Guardar a chave de API em texto puro ou cifrada reversível.

  ```typescript
  // errado: quem lê o banco usa a chave
  await prisma.chaveApi.create({ data: { valor: chave } });
  ```

- Aceitar operação de dinheiro sem `Idempotency-Key`.
- Enviar webhook dentro da transação ou na própria requisição, sem fila.
- Assinar o objeto e depois serializar de novo de outro jeito no envio.
- Renomear campo ou código de erro em `/v1`.
- Expor o nome do provedor no payload (ADR-008).
- Chamar qualquer URL que o cliente cadastrar sem validar (SSRF).

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RF-API-01 a RF-API-06, RF-AUD-01,
  RNF-06, RNF-13, HU08, ADR-008, ADR-010, Matriz de permissões.
- Guias: `../wabazsms-docs/guias/tecnologias/nestjs.md`,
  `../wabazsms-docs/guias/tecnologias/zod.md`,
  `../wabazsms-docs/guias/tecnologias/orval.md`,
  `../wabazsms-docs/guias/tecnologias/bullmq.md`.
- Skills relacionadas: `seguranca`, `carteira-financeiro`, `filas-tarefas`,
  `logs-erros`, `database`.
