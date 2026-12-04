---
name: bullmq
description: >-
  Padrões de filas e tarefas em segundo plano com BullMQ 6 e @nestjs/bullmq 12 na API
  do WabazSMS: definição de fila, produtor atrás de porta, processador fino,
  idempotência por jobId, tarefas atrasadas, Job Schedulers, retentativa com backoff,
  UnrecoverableError, concorrência, eventos e encerramento gracioso. Use ao criar ou
  alterar arquivos .fila.ts ou .processador.ts, agendar expiração de pedido, consulta
  de status a provedor, troca de provedor, webhook de saída, retirada de landing ou
  limpeza de dados. Palavras-gatilho: bullmq, fila, job, tarefa, worker, processador,
  agendar, delay, cron, retry, backoff, scheduler. Não use para configuração do
  servidor Redis (skill redis).
---

# BullMQ

## Visão geral

Tarefas em segundo plano sobre o Redis (ADR-005). BullMQ 6 removeu `repeat` e mudou
APIs; siga esta skill e o guia `../wabazsms-docs/guias/tecnologias/bullmq.md`, não
exemplos antigos da internet.

## Regras (faça)

- Um arquivo `<nome>.fila.ts` por fila, com o nome da fila, os nomes das tarefas e o
  esquema Zod dos dados.

  ```ts
  export const FILA_PEDIDOS = 'pedidos';
  export const TarefasPedidos = { expirar: 'expirar-pedido' } as const;
  export const esquemaExpirarPedido = z.object({ pedidoId: z.uuid() });
  ```

- A aplicação conhece só uma **porta** (`AgendadorExpiracao`); o adaptador na
  `infraestrutura` usa `@InjectQueue`.
- Use **`jobId` determinístico** para não duplicar tarefa (sem `:` e não só dígitos):

  ```ts
  await this.fila.add(TarefasPedidos.expirar, { pedidoId }, {
    jobId: `expirar-${pedidoId}`,
    delay: Math.max(0, expiraEm.getTime() - Date.now()),
  });
  ```

- Processador fino: valida `job.data` com Zod, chama o caso de uso, abre contexto de
  log com `runInContext`. Regra de negócio fica no caso de uso.

  ```ts
  @Processor(FILA_PEDIDOS, { concurrency: 5 })
  export class ExpirarPedidoProcessador extends WorkerHost {
    async process(job: Job): Promise<void> {
      if (job.name !== TarefasPedidos.expirar) return;
      const dados = esquemaExpirarPedido.safeParse(job.data);
      if (!dados.success) throw new UnrecoverableError('Dados de tarefa inválidos');
      await this.expirarPedido.executar(dados.data);
    }
  }
  ```

- Todo caso de uso chamado por fila é **idempotente**: retentativa e tarefa *stalled*
  repetem a execução. Confira o estado no banco antes de agir; dinheiro usa chave de
  idempotência no livro-caixa.
- Erro definitivo (entrada inválida, 4xx do cliente do webhook) →
  `UnrecoverableError`. Erro transitório (timeout, 5xx) → `Error` comum.
- Retentativa com `attempts` + `backoff: { type: 'exponential', delay, jitter }`.
- Recorrência só com `upsertJobScheduler(id, { pattern | every, tz }, { name, data, opts })`,
  registrado na inicialização (é idempotente).
- Configure limpeza: `removeOnComplete: { age, count }` e `removeOnFail: { age }`.
- Ouça falhas (`@OnWorkerEvent('failed')`) e logue `fila`, `jobId`, `tentativa` e a
  mensagem do erro.
- `app.enableShutdownHooks()` no `main.ts`: sem isso os workers não fecham com cuidado.
- Teste o processador com `Job` simulado (unitário) e o fluxo com Redis real
  (`*.integracao.spec.ts`), fechando `worker` e `fila` no `afterAll`.

## Anti-padrões (não faça)

- `repeat`, `Repeat`, `utc: true`, `debounce`, `job.discard()`: removidos no BullMQ 6.

  ```ts
  // errado (BullMQ 5): não existe mais
  await fila.add('limpeza', {}, { repeat: { pattern: '0 3 * * *' } });
  ```

- Dado sensível ou valor de carteira em `job.data` (fica em texto claro no Redis).
  Passe só identificadores.
- Regra de negócio dentro do processador.
- `jobId` em Job Scheduler (não é aceito).
- Processador em processo separado (`processors: [...]`): perde injeção de dependência.
- Instância ioredis própria no worker sem `maxRetriesPerRequest: null`.
- Esquecer de instalar `ioredis` junto (no BullMQ 6 ele é *peer* opcional).

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/bullmq.md`
- PRD: `../wabazsms-docs/prd.md` (ADR-005, RNF-09, RF-ROT, RF-LP)
- Skills relacionadas: `.agents/skills/filas-tarefas/`, `.agents/skills/tecnologias/redis/`,
  `.agents/skills/tecnologias/pino/`, `.agents/skills/carteira-financeiro/`,
  `.agents/skills/tecnologias/testcontainers/`
