---
name: pino
description: >-
  Padrões de log estruturado com pino 10, pino-http 11 e nestjs-pino 5 na API do
  WabazSMS: LoggerModule na raiz, PinoLogger injetado, requestId de correlação,
  usuarioId e organizacaoId via assign, redação de dados sensíveis, níveis por
  ambiente e contexto de log em processadores de fila. Use ao escrever qualquer log,
  configurar o LoggerModule, mexer em redact, serializers, genReqId, LOG_LEVEL ou ao
  logar chamada a provedor e erro. Palavras-gatilho: log, logger, pino, nestjs-pino,
  PinoLogger, requestId, redact, mascarar, console.log. Não use para o formato de erro
  devolvido ao usuário (skill logs-erros).
---

# Pino

## Visão geral

Todo log da API é JSON do Pino, com `requestId`, `usuarioId` e `organizacaoId`, e
nunca contém senha, token, chave, segredo, CPF, CNPJ, código recebido nem URL de
provedor com `api_key` (RNF-10). Guia: `../wabazsms-docs/guias/tecnologias/pino.md`.

## Regras (faça)

- Registre `LoggerModule.forRootAsync` **uma vez**, no módulo raiz de logs; ele é
  global. No `main.ts`: `bufferLogs: true`, `app.useLogger(app.get(Logger))` e
  `app.useGlobalInterceptors(new LoggerErrorInterceptor())`.
- Injete `PinoLogger` com contexto; objeto primeiro, mensagem depois, em português.

  ```ts
  constructor(
    @InjectPinoLogger(ConsultarStatusProvedorAdaptador.name)
    private readonly logger: PinoLogger,
  ) {}

  this.logger.info({ pedidoId, provedor: 'sms24h', duracaoMs }, 'status consultado');
  ```

- `requestId`: `genReqId` próprio que aceita `x-request-id` só se for UUID, senão gera
  `randomUUIDv7()` (Node 26.1+), e devolve o cabeçalho `X-Request-Id`. O mesmo id é o código de
  rastreio do Problem Details.
- Depois de validar a sessão, `this.logger.assign({ usuarioId, organizacaoId })`, com
  `assignResponse: true` no módulo para o log de fim da requisição.
- Mantenha a lista de `redact.paths` atualizada; ao logar objeto com campo sensível
  novo, acrescente o caminho exato (o curinga `*` cobre um nível).
- Serializador de `req` que registra só o caminho, sem query string (webhooks e
  provedores levam segredo na URL).
- Em processador de fila ou script, abra contexto com `runInContext`:

  ```ts
  await this.logger.runInContext(async () => {
    this.logger.assign({ fila: FILA_PEDIDOS, jobId: job.id, tentativa: job.attemptsMade });
    await this.casoDeUso.executar(dados);
  });
  ```

- Níveis: `info` em produção, `debug` local (com `pino-pretty` como *transport*),
  `silent` nos testes, via `LOG_LEVEL` validado com Zod.
- Converta erro de cliente HTTP em erro do domínio antes de logar.

## Anti-padrões (não faça)

- `console.log`, `console.error` ou `new Logger()` do Nest sem o Pino por trás.

  ```ts
  // errado: sem JSON, sem requestId, sem redação
  console.log('pedido criado', pedido);
  ```

- Logar `req.body`, `job.data`, objeto de erro do axios/fetch inteiro ou a URL de
  chamada a provedor (sms24h leva `api_key` na query).
- Importar `LoggerModule` em módulo de funcionalidade (loga cada requisição duas
  vezes, sem aviso).
- Logar no domínio: o domínio não importa nada de fora.
- Montar caminho de `redact` a partir de entrada do usuário.
- `pino-pretty` em produção; deep import `nestjs-pino/PinoLogger` (não existe na v5).

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/pino.md`
- PRD: `../wabazsms-docs/prd.md` (RNF-10, RNF-11, ADR-017)
- Skills relacionadas: `.agents/skills/logs-erros/`, `.agents/skills/seguranca/`,
  `.agents/skills/tecnologias/bullmq/`, `.agents/skills/tecnologias/nestjs/`
