---
name: seguranca
description: >-
  Segurança do wabazsms-api segundo o OWASP ASVS nível 2: validação Zod de toda
  entrada, isolamento por organização em toda consulta, autorização por perfil
  conforme a matriz do PRD, sessão no Redis com cookie HttpOnly, Secure e SameSite,
  CSRF, argon2id, 2FA, limite de requisições, cabeçalhos, CORS restrito, segredos com
  AES-256-GCM, webhooks recebidos (assinatura, tempo constante, janela contra
  reenvio), LGPD, retenção e proibições de chamadas reais. Use ao criar rota, guard,
  consulta a dado de negócio, webhook de entrada, armazenamento de segredo, regra de
  retenção ou qualquer código que trate credencial ou dado pessoal. Não use para o
  fluxo de cadastro e login em si (skill autenticacao-organizacoes).
---

# Segurança

## Visão geral

A meta é OWASP ASVS nível 2 (PRD, Restrições). O produto movimenta dinheiro e guarda
tokens da Meta e credenciais de provedores, então um vazamento ou um acesso cruzado
entre organizações é o pior incidente possível. Esta skill reúne as defesas que valem
em todo módulo.

## Regras (faça)

- **Valide toda entrada externa com Zod antes de usar:** corpo, query, parâmetros,
  cabeçalhos relevantes, webhook recebido, dado de job e resposta de provedor
  (constituição, seção 11). Use `.strict()` para recusar campo desconhecido.

  ```typescript
  export const criarRecargaEsquema = z
    .object({ valorCentavos: z.coerce.bigint().positive() })
    .strict();
  ```

- **Filtre toda consulta a dado de negócio pela organização do contexto.** O
  `organizacaoId` vem da sessão (organização ativa) ou da chave de API, nunca do corpo,
  da query ou da URL. Repositório recebe `organizacaoId` como parâmetro obrigatório.

  ```typescript
  buscarPorId(organizacaoId: string, id: string) {
    return this.prisma.pedido.findFirst({ where: { id, organizacaoId } });
  }
  ```

  Recurso de outra organização responde como "não encontrado", para não confirmar que
  ele existe.

- **Autorize por perfil em toda rota, conforme a matriz de permissões do PRD.** Perfis
  da organização (`ADMIN`, `OPERADOR`, `FINANCEIRO`) e perfis da plataforma
  (`SUPER_ADMIN`, `SUPORTE`) são verificados por guards distintos. A matriz ainda tem
  `[NECESSITA CLARIFICAÇÃO: confirmar a matriz]` (em especial Financeiro ver pedidos e
  Operador ver saldo): ao implementar essas duas permissões, pergunte antes.

  ```typescript
  @Post('recargas')
  @Perfis('ADMIN', 'FINANCEIRO')
  criarRecarga(/* ... */) {}

  @Post('admin/carteiras/:id/ajustes')
  @PerfisPlataforma('SUPER_ADMIN')       // Suporte é só leitura (RF-ADM-04)
  ajustarSaldo(/* ... */) {}
  ```

  Rota sem decorator de perfil deve falhar fechada (guard global nega por padrão).
  Não existe "entrar como cliente" (RF-ADM-05).

- **Sessão no servidor (Redis) com cookie `HttpOnly`, `Secure` e `SameSite`**
  (RNF-04, ADR-004). Regenere o id da sessão no login e na troca de privilégio; guarde
  o índice de sessões por usuário para derrubá-las na hora (RF-AUT-11 e RF-AUT-12).
- **Proteja contra CSRF** toda rota autenticada por cookie que muda estado (token
  anti-CSRF validado no servidor, além do `SameSite`). Rotas da API pública
  autenticadas por chave não usam cookie e ficam fora desse mecanismo.
- **Senhas com argon2id**, parâmetros mínimos do OWASP Password Storage Cheat Sheet,
  configuráveis. Nunca compare hash com `===`; use a função `verify` da biblioteca.
  A política de senha (tamanho mínimo etc.) segue o ASVS 2 e deve estar na spec; se não
  estiver, pergunte.
- **2FA TOTP com códigos de recuperação** (RF-AUT-08); obrigatória para Admin e perfis
  da plataforma (RF-AUT-09). Segredo TOTP criptografado; códigos de recuperação só em
  hash e de uso único. Ver skill `autenticacao-organizacoes`.
- **Limite de requisições por IP e por usuário** em login, cadastro, recarga, pedido e
  API pública (RNF-06), com contadores no Redis. Os valores dos limites não estão no
  PRD: leia de configuração e, se a spec não os definir, pergunte.
- **Cabeçalhos de segurança e CORS restrito** (RNF-08): CSP, HSTS,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`; CORS só para a origem do app,
  lida da configuração. O subdomínio do app ainda está
  `[NECESSITA CLARIFICAÇÃO: subdomínios do app, da API e do site em cronn.dev]`.
- **Segredo de terceiro no banco é criptografado com AES-256-GCM** (RNF-05): tokens da
  Meta, credenciais de provedores, segredo TOTP. A chave mestra vem de variável de
  ambiente validada na inicialização, nunca do banco nem do repositório. Grave a versão
  da chave junto do dado para permitir rotação.

  ```typescript
  // compartilhado/infraestrutura/criptografia/cifrador-aes-gcm.ts
  cifrar(texto: string): SegredoCifrado {
    const iv = randomBytes(12);
    const cifra = createCipheriv('aes-256-gcm', this.chaveMestra, iv);
    const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
    return { versaoChave: this.versao, iv, tag: cifra.getAuthTag(), dados };
  }
  ```

  IV aleatório e novo a cada cifragem; nunca reutilize IV com a mesma chave.

- **Webhook recebido: assinatura, tempo constante e janela contra reenvio** (RNF-07).
  Calcule a assinatura sobre o corpo bruto, compare com `timingSafeEqual` (após checar
  o tamanho), recuse carimbo de tempo fora da janela configurada e ignore evento já
  processado (id guardado). O formato da assinatura de cada parceiro está no guia
  dele; não deduza.

  ```typescript
  function assinaturaConfere(esperada: Buffer, recebida: Buffer): boolean {
    return esperada.length === recebida.length && timingSafeEqual(esperada, recebida);
  }
  ```

- **Webhook sem assinatura verificável é só um aviso** (RF-ROT-08): use-o para
  disparar uma consulta à API do provedor e só confie no que a API devolver. Para a
  OnlineSim, a URL leva um token secreto (PRD, Riscos), comparado em tempo constante.
- **LGPD e retenção** (RNF-09): texto do SMS e código apagados 30 dias após o
  recebimento (RF-PED-13); registros de acesso guardados por 6 meses (Marco Civil);
  registros financeiros por 5 anos. Colete só o necessário; CPF e CNPJ nunca em log.
- **Chave de API de cliente:** guardada só em hash, mostrada uma única vez (RF-API-03),
  com escopos e lista opcional de IPs. Ver skill `api-publica-webhooks`.
- **Auditoria imutável** de toda ação de dinheiro, permissão, chave de API, conexão com
  a Meta e ajuste manual, com quem, o quê, quando e IP (RF-AUD-01).
- **IP do cliente:** confie em `X-Forwarded-For` só a partir do proxy do EasyPanel
  (configuração de proxy confiável). Sem isso, limite por IP e lista de IPs da API
  viram enfeite.

## Proibições (constituição, seção 4)

- Não chamar provedor de números (sms24h, ChipSMS, OnlineSim, SVN), Mercado Pago de
  produção nem Meta com credencial real: gasta dinheiro ou altera contas reais. Teste
  usa adaptador falso; Mercado Pago, só credencial de teste.
- Não usar chave de API de nenhuma IA sem autorização explícita.
- Não escrever em banco fora de teste, não migrar produção, não mexer na AWS nem no
  EasyPanel sem pedido explícito.
- Não colocar segredo em código, log, resposta, teste, spec ou memória.

## Anti-padrões (não faça)

- Confiar no `organizacaoId` enviado pelo cliente.

  ```typescript
  // errado: qualquer usuário lê pedidos de qualquer organização
  @Get(':organizacaoId/pedidos')
  listar(@Param('organizacaoId') organizacaoId: string) {
    return this.prisma.pedido.findMany({ where: { organizacaoId } });
  }
  ```

- Comparar assinatura com `===` (vaza tempo) ou calcular HMAC sobre o JSON já
  reserializado em vez do corpo bruto.
- Guardar token da Meta ou credencial de provedor em texto puro, ou a chave mestra numa
  tabela.
- Devolver o token da Meta ou o segredo de webhook ao app (RF-META-02).
- Renderizar HTML vindo do cliente na landing (RF-LP-05).
- Logar URL do sms24h com a chave de API na query.
- Responder 403 para recurso de outra organização (confirma que o id existe).

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — Restrições, Matriz de permissões,
  RNF-04 a RNF-10, RF-AUT-08 a 12, RF-ROT-08, RF-META-02, RF-LP-05, RF-API-03,
  RF-ADM-04, RF-ADM-05, RF-AUD-01, ADR-004, ADR-011.
- Constituição: `.agents/rules/AGENTS.md` (seções 4, 10 e 11).
- Guias: `../wabazsms-docs/guias/tecnologias/redis.md`,
  `../wabazsms-docs/guias/tecnologias/zod.md`,
  `../wabazsms-docs/guias/integracoes/cloudflare-turnstile.md`,
  `../wabazsms-docs/guias/integracoes/onlinesim.md`,
  `../wabazsms-docs/guias/integracoes/sms24h.md`.
- Referências externas: OWASP ASVS, nível 2 (a versão adotada é fixada na spec de
  fundação); OWASP Password Storage Cheat Sheet.
- Skills relacionadas: `autenticacao-organizacoes`, `api-publica-webhooks`,
  `logs-erros`, `database`, `provedores-roteamento`.
