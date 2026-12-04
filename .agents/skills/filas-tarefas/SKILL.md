---
name: filas-tarefas
description: >-
  Tarefas em segundo plano do wabazsms-api com BullMQ: quais filas existem, jobs
  idempotentes por jobId, retentativa com backoff, processadores finos que validam o
  dado com Zod e chamam um caso de uso, jobs atrasados e periódicos, expiração de
  pedidos, consulta a provedores sem webhook, cache de preço e saldo de provedores,
  entrega de webhooks de saída, e-mails, sincronização com a Meta, retirada de
  landings e limpeza por retenção. Use ao criar ou alterar fila, job, processador,
  agendamento, retentativa ou rotina periódica. Não use para configuração da
  biblioteca em si (skill tecnologias/bullmq).
---

# Filas e tarefas

## Visão geral

O que não pode depender da requisição HTTP ou precisa acontecer no tempo certo roda em
BullMQ, sobre o Redis existente (ADR-005). Todo job pode rodar mais de uma vez
(retentativa, reinício, job duplicado), então todo processador precisa ser idempotente.

## Filas

Nomes propostos a partir dos requisitos. A lista oficial nasce nas specs; se a fila já
existir no código, use a existente e não crie outra com o mesmo papel.

| Fila | Para quê | Requisito |
|---|---|---|
| `pedidos-expiracao` | Expirar pedido no fim da janela e liberar a reserva | RF-PED-05 |
| `provedores-consulta` | Consultar código em provedor sem webhook; confirmar código de webhook sem assinatura | RF-ROT-07, RF-ROT-08 |
| `provedores-ofertas` | Atualizar cache de preço, disponibilidade e cotação do dólar | RF-ROT-02 |
| `provedores-saldo` | Consultar saldo dos provedores e alertar abaixo de R$ 100,00 | RF-ROT-10 |
| `pagamentos-conciliacao` | Consultar a cobrança no Mercado Pago após o webhook e creditar | RF-CAR-04 |
| `webhooks-entrega` | Entregar webhook de saída com retentativa | RF-API-04, RF-API-05 |
| `notificacoes-email` | E-mails transacionais pelo SES | RF-NOT-01 |
| `meta-sincronizacao` | Sincronizar BMs, WABAs, números, qualidade e limites | RF-META-03 |
| `meta-ativacao` | Avançar as etapas da ativação na WABA | RF-META-06 |
| `landings-retirada` | Retirar landing ao vencer e avisar perto do fim | RF-LP-04, RF-NOT-02 |
| `retencao-limpeza` | Apagar código e texto do SMS após 30 dias; aplicar prazos do RNF-09 | RF-PED-13, RNF-09 |

## Regras (faça)

- **Processador fino:** valida o dado do job com Zod e chama um caso de uso. Nada de
  regra, Prisma ou chamada externa direto no processador.

  ```typescript
  // pedidos/infraestrutura/filas/expirar-pedido.processador.ts
  @Processor('pedidos-expiracao')
  export class ExpirarPedidoProcessador extends WorkerHost {
    constructor(private readonly expirarPedido: ExpirarPedidoCasoDeUso) { super(); }

    async process(job: Job<unknown>): Promise<void> {
      const dados = expirarPedidoJobEsquema.parse(job.data);
      await this.expirarPedido.executar({ pedidoId: dados.pedidoId });
    }
  }
  ```

- **Caso de uso chamado por job é idempotente pelo estado:** se o pedido já tem código,
  já foi cancelado ou expirado, ele termina sem efeito. Em dinheiro, a restrição única
  no lançamento é a última barreira (skill `carteira-financeiro`).

  ```typescript
  async executar({ pedidoId }: ExpirarPedidoEntrada) {
    await this.transacao.emTransacao(async () => {
      const pedido = await this.pedidos.bloquearPorId(pedidoId);
      if (!pedido.podeExpirar(this.relogio.agora())) return;
      pedido.expirar(this.relogio.agora());
      await this.provedores.cancelar(pedido.tentativaAtual()); // conforme o fluxo da spec
      await this.carteira.liberar({ pedidoId, organizacaoId: pedido.organizacaoId });
      await this.pedidos.salvar(pedido);
    });
  }
  ```

  Onde a chamada ao provedor fica em relação à transação (antes, dentro ou em job
  próprio) é decisão da spec do pedido; não segure transação aberta esperando rede sem
  essa decisão.

- **`jobId` determinístico derivado do assunto**, para que o mesmo fato não gere dois
  jobs: `expirar-pedido-${pedidoId}`, `entregar-webhook-${entregaId}`,
  `conciliar-recarga-${referencia}`. Evite `:` e ids só numéricos no `jobId` (confira as
  restrições no guia do BullMQ).

  ```typescript
  await this.filaExpiracao.add('expirar', { pedidoId }, {
    jobId: `expirar-pedido-${pedidoId}`,
    delay: janela.emMilissegundos(),
  });
  ```

  Um `jobId` igual a um job ainda guardado é ignorado pelo BullMQ: combine isso com a
  política de remoção (`removeOnComplete`/`removeOnFail`) definida na spec.

- **Retentativa com backoff exponencial** para falha transitória (rede, 5xx, limite do
  parceiro), com número de tentativas e atraso em configuração. Erro permanente (dado
  inválido, regra de negócio) não deve ser retentado: use `UnrecoverableError` ou
  equivalente conforme o guia.

  ```typescript
  { attempts: config.filas.webhooks.tentativas, backoff: { type: 'exponential', delay: config.filas.webhooks.atrasoMs } }
  ```

- **Expiração de pedido** (RF-PED-05): job atrasado agendado na criação do pedido para o
  fim da janela. A duração da janela está
  `[NECESSITA CLARIFICAÇÃO: duração da janela exibida ao cliente]`: leia de
  configuração, não fixe.
- **Consulta a provedor sem webhook** (RF-ROT-07): job repetido por pedido aguardando
  código, com intervalo em configuração, que para sozinho quando o pedido sai de
  `AGUARDANDO_CODIGO`. Webhook sem assinatura (RF-ROT-08) só enfileira uma consulta.
- **Rotinas periódicas** (ofertas, saldo, sincronização da Meta, retenção, varredura de
  landings e de pedidos vencidos) usam o agendador de jobs repetidos do BullMQ descrito
  no guia, com um agendador por rotina e intervalos em configuração.
- **Entrega de webhook de saída** (RF-API-05): cada tentativa é registrada em
  `entregas_webhook` antes de lançar o erro que provoca a retentativa.
- **Enfileire efeitos colaterais depois do commit** da transação que os originou
  (notificação, webhook, e-mail). Job enfileirado dentro de uma transação que sofre
  rollback dispara um efeito de algo que não aconteceu.
- **Logue início, fim e falha de job** com `fila`, `jobId`, `tentativa` e o id do
  assunto, nunca o dado sensível do job.
- **Testes:** caso de uso testado sem fila; processador testado com job falso,
  inclusive dado inválido; integração com Redis real (Testcontainers) para
  agendamento, repetição e `jobId` duplicado.

## Anti-padrões (não faça)

- Lógica de negócio dentro do processador.

  ```typescript
  // errado
  async process(job: Job) {
    const pedido = await this.prisma.pedido.findUnique({ where: { id: job.data.pedidoId } });
    await this.prisma.lancamento.create({ data: { tipo: 'LIBERACAO', /* ... */ } });
  }
  ```

- `jobId` aleatório (ou ausente) em job que precisa ser único por assunto.
- `setTimeout` ou `setInterval` no processo da API para tarefa que precisa sobreviver a
  reinício.
- Retentar indefinidamente erro de regra de negócio.
- Confiar em `job.data` sem validar.
- Fixar janela, intervalo ou número de tentativas no código.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — ADR-005, RF-PED-05, RF-PED-13,
  RF-ROT-02, RF-ROT-07, RF-ROT-08, RF-ROT-10, RF-CAR-04, RF-API-04, RF-API-05,
  RF-META-03, RF-META-06, RF-LP-04, RF-NOT-01, RF-NOT-02, RNF-09.
- Guias: `../wabazsms-docs/guias/tecnologias/bullmq.md`,
  `../wabazsms-docs/guias/tecnologias/redis.md`.
- Skills relacionadas: `arquitetura`, `carteira-financeiro`, `provedores-roteamento`,
  `api-publica-webhooks`, `tecnologias/bullmq`, `tecnologias/redis`.
