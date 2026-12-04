---
name: pagamentos-mercadopago
description: >-
  Recarga Pix do wabazsms-api pelo Mercado Pago: Orders API na aplicação própria do
  WabazSMS, cliente REST próprio, QR Code e Pix Copia e Cola, webhook validado por
  x-signature, crédito na carteira só depois de consultar a API, crédito no máximo uma
  vez, idempotência, mensagens genéricas ao usuário com detalhe no log e lições do
  WABAZ. Use ao mexer no módulo pagamentos, em recarga, cobrança Pix, order, webhook
  do Mercado Pago ou conciliação. Não use para o livro-caixa em si (skill
  carteira-financeiro).
---

# Pagamentos com Mercado Pago

## Visão geral

A carteira é recarregada por Pix (RF-CAR-02 a RF-CAR-05). A cobrança é criada pela
Orders API do Mercado Pago, numa aplicação do Mercado Pago só do WabazSMS, separada da
do WABAZ (ADR-007). Crédito errado ou duplicado é dinheiro perdido, então o webhook
nunca credita sozinho: ele só dispara uma consulta à API.

## Regras (faça)

- **Leia o guia antes de escrever qualquer chamada.** Endpoints, campos da order,
  estados, formato do `x-signature`, cabeçalhos e as lições aprendidas no WABAZ estão
  em `../wabazsms-docs/guias/integracoes/mercado-pago.md`. O WABAZ usa a Payments API;
  o WabazSMS usa a Orders API, então não copie código do WABAZ sem conferir.

- **Cliente REST próprio atrás de uma porta**, sem SDK, com resposta validada por Zod.

  ```typescript
  // pagamentos/aplicacao/portas/gateway-pix.porta.ts
  export interface GatewayPixPorta {
    criarCobranca(entrada: CriarCobrancaPix): Promise<CobrancaPixCriada>; // QR, copia e cola, expiração
    consultarCobranca(referenciaExterna: string): Promise<SituacaoCobranca>;
  }
  ```

  O adaptador fica em `infraestrutura/adaptadores/mercado-pago.adaptador.ts`. A criação
  usa `POST /v1/orders` com tipo `online` e método `pix` (ADR-007); os demais campos vêm
  do guia.

- **Criar recarga:** valide o valor (R$ 10,00 a R$ 2.000,00, RF-CAR-02), exija e-mail
  confirmado (RF-AUT-06), perfil Admin ou Financeiro (matriz) e o aceite dos Termos de
  Uso antes da primeira recarga (RF-CAR-07). Grave a recarga como pendente, crie a
  cobrança e devolva QR Code, Pix Copia e Cola e prazo de expiração (RF-CAR-03). O prazo
  de expiração da cobrança não está no PRD: configuração + pergunta.

- **Envie uma chave de idempotência ao Mercado Pago na criação**, derivada do id da
  recarga, para que um reenvio não crie duas cobranças (cabeçalho conforme o guia). Na
  nossa API, a rota exige `Idempotency-Key` (RF-API-06).

- **Webhook: valide o `x-signature` primeiro** (RF-CAR-04, RNF-07), com o segredo do
  webhook da aplicação do WabazSMS, comparação em tempo constante e tolerância de tempo
  configurada. Monte o texto assinado exatamente como o guia descreve. Assinatura
  inválida responde erro e não processa.

  ```typescript
  @Post('webhooks/mercado-pago')
  async receber(@Req() requisicao: RequisicaoComCorpoBruto) {
    this.validadorAssinatura.validar(requisicao); // lança se inválida
    const aviso = avisoMercadoPagoEsquema.parse(requisicao.body);
    await this.filaConciliacao.add('conciliar-recarga', { referenciaExterna: aviso.referencia }, {
      jobId: `conciliar-recarga-${aviso.referencia}`,
    });
    return { recebido: true };
  }
  ```

  Responda rápido e processe em job: a resposta lenta faz o Mercado Pago reenviar.

- **Crédito só depois de consultar a cobrança na API** (RF-CAR-04). O caso de uso
  `ConfirmarRecargaCasoDeUso` consulta a order, confere situação paga, valor e
  referência à recarga desta organização, e só então credita.

  ```typescript
  async executar({ referenciaExterna }: ConfirmarRecargaEntrada) {
    const situacao = await this.gateway.consultarCobranca(referenciaExterna);
    if (situacao.tipo !== 'PAGA') return; // outros estados: conforme o guia
    await this.transacao.emTransacao(async () => {
      const recarga = await this.recargas.bloquearPorReferencia(referenciaExterna);
      if (recarga.estaConfirmada()) return;                 // RF-CAR-05
      recarga.confirmar(situacao.valorPago, this.relogio.agora()); // recusa valor divergente
      await this.recargas.salvar(recarga);
      await this.carteira.creditar({ organizacaoId: recarga.organizacaoId, valor: recarga.valor, referencia: { tipo: 'RECARGA', id: recarga.id } });
    });
  }
  ```

- **Crédito no máximo uma vez** (RF-CAR-05): restrição única na referência externa da
  recarga e no lançamento `CREDITO` por recarga, além da verificação de estado. Webhook
  repetido, fora de ordem ou simultâneo não gera segundo crédito.
- **Valor pago diferente do valor da recarga** não credita automaticamente: registra,
  loga e alerta. O tratamento definitivo não está no PRD; pergunte.
- **Recarga confirmada** dispara e-mail (RF-NOT-01), notificação no app (RF-NOT-02) e
  webhook de saída `recarga confirmada` (RF-API-04), todos depois do commit, por fila.
- **Mensagem ao usuário é genérica; detalhe só no log.** Erro do Mercado Pago nunca vai
  cru para a tela.

  ```typescript
  throw new ErroDominio({
    codigo: 'PAGAMENTO_COBRANCA_INDISPONIVEL',
    tipo: 'INTEGRACAO',
    mensagemUsuario: 'Não conseguimos gerar o Pix agora. Tente de novo em alguns minutos.',
    contexto: { status: resposta.status, recargaId },
  });
  ```

- **Credenciais:** access token e segredo do webhook em variável de ambiente validada,
  nunca em log nem em resposta. Em desenvolvimento e teste, só credencial de teste do
  Mercado Pago; produção, nunca sem pedido explícito.
- **Teste com gateway falso** para casos de uso e com respostas gravadas do guia para o
  adaptador. Integração (Testcontainers) cobre webhook repetido e simultâneo.

## Anti-padrões (não faça)

- Creditar a partir do corpo do webhook.

  ```typescript
  // errado: qualquer um que conheça a URL gera saldo
  if (body.status === 'paid') await carteira.creditar(body.amount);
  ```

- Comparar assinatura com `===` ou validar sobre o JSON reserializado.
- Reaproveitar a aplicação, o token ou o segredo de webhook do WABAZ (ADR-007).
- Usar a Payments API (`/v1/payments`) para criar a cobrança.
- Valor da recarga em reais com casa decimal (`10.5`); use `Dinheiro`.
- Exibir ao usuário o JSON de erro do Mercado Pago.
- Usar credencial de produção em teste ou em desenvolvimento.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RF-CAR-02 a RF-CAR-07, RF-API-04,
  RF-API-06, RF-AUT-06, RF-NOT-01, RF-NOT-02, RNF-07, RNF-11, RNF-13, ADR-007.
- Guia: `../wabazsms-docs/guias/integracoes/mercado-pago.md` (inclui lições do WABAZ).
- Constituição: `.agents/rules/AGENTS.md` (seção 4: só credencial de teste).
- Skills relacionadas: `carteira-financeiro`, `filas-tarefas`, `seguranca`,
  `logs-erros`, `api-publica-webhooks`.
