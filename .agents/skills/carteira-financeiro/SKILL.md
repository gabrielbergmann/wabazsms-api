---
name: carteira-financeiro
description: >-
  Regras de dinheiro do wabazsms-api: tipo Dinheiro em centavos bigint, carteira por
  organização, livro-caixa de lançamentos imutáveis (CREDITO, RESERVA, CAPTURA,
  LIBERACAO, ESTORNO, AJUSTE), saldo disponível e reservado derivados, reserva no
  pedido, captura quando o código chega, liberação quando falha, código entregue é
  venda concluída, recarga mínima e máxima, saldo sem devolução e sem expiração,
  ajuste e estorno manuais com motivo, idempotência e testes obrigatórios. Use ao
  mexer em carteira, saldo, extrato, reserva, cobrança, estorno, ajuste, preço ou
  qualquer valor monetário. Não use para a integração Pix com o Mercado Pago (skill
  pagamentos-mercadopago).
---

# Carteira e financeiro

## Visão geral

Cada organização tem uma carteira pré-paga em reais (RF-CAR-01). O saldo nunca é um
número gravado e editado: é a soma de lançamentos imutáveis. Erro aqui é dinheiro real
perdido pelo cliente ou pela Cronn, por isso estas regras exigem 100% de cobertura e
teste de integração com PostgreSQL real (RNF-12).

## Regras (faça)

- **Todo valor é `Dinheiro`: centavos `bigint` com moeda explícita** (ADR-006). O tipo
  é imutável e recusa operação entre moedas diferentes.

  ```typescript
  // compartilhado/dominio/dinheiro.ts
  export class Dinheiro {
    private constructor(readonly centavos: bigint, readonly moeda: Moeda) {}

    static deCentavos(centavos: bigint, moeda: Moeda = 'BRL'): Dinheiro {
      return new Dinheiro(centavos, moeda);
    }

    somar(outro: Dinheiro): Dinheiro {
      this.exigirMesmaMoeda(outro);
      return new Dinheiro(this.centavos + outro.centavos, this.moeda);
    }

    ehMenorQue(outro: Dinheiro): boolean {
      this.exigirMesmaMoeda(outro);
      return this.centavos < outro.centavos;
    }
  }
  ```

- **Conversão de dólar para real guarda a cotação usada** (ADR-006, RF-ROT-02). A
  cotação nunca é `number` de ponto flutuante. A regra de arredondamento da conversão
  não está no PRD: defina na spec ou pergunte antes de implementar.

- **Saldo é derivado do livro-caixa.** Convenção: `valor_centavos` sempre positivo e o
  tipo diz o efeito.

  | Tipo | Disponível | Reservado | Quando |
  |---|---|---|---|
  | `CREDITO` | + | | Recarga Pix confirmada (RF-CAR-04) |
  | `RESERVA` | − | + | Pedido criado (RF-PED-03) |
  | `CAPTURA` | | − | Código entregue (RF-PED-04) |
  | `LIBERACAO` | + | − | Pedido expirado, cancelado ou falho sem código (RF-PED-05, RF-PED-06) |
  | `ESTORNO` | + | | Estorno manual do Super Admin com motivo (RF-ADM-03) |
  | `AJUSTE` | + ou − | | Ajuste manual do Super Admin com motivo (RF-CAR-09) |

  Como o sinal do `AJUSTE` é representado (campo de sentido ou valor com sinal) e se um
  ajuste pode deixar o saldo negativo não está no PRD: decida na spec ou pergunte.

- **Toda movimentação acontece numa transação com a carteira bloqueada**
  (`SELECT ... FOR UPDATE`), lendo o saldo depois do bloqueio (RNF-13). Ver skill
  `database`.

  ```typescript
  async reservar(entrada: ReservarEntrada): Promise<void> {
    await this.transacao.emTransacao(async () => {
      const carteira = await this.carteiras.bloquearPorOrganizacao(entrada.organizacaoId);
      const saldo = await this.lancamentos.calcularSaldo(carteira.id);
      if (saldo.disponivel.ehMenorQue(entrada.valor)) {
        throw CarteiraErros.saldoInsuficiente(entrada.valor.subtrair(saldo.disponivel));
      }
      await this.lancamentos.inserir(
        Lancamento.reserva(carteira.id, entrada.valor, { tipo: 'PEDIDO', id: entrada.pedidoId }),
      );
    });
  }
  ```

- **Saldo insuficiente recusa a operação e diz quanto falta recarregar** (RF-CAR-08),
  com o código `CARTEIRA_SALDO_INSUFICIENTE`.

  ```typescript
  static saldoInsuficiente(falta: Dinheiro) {
    return new ErroDominio({
      codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `Saldo insuficiente. Recarregue pelo menos ${formatarReais(falta)} para continuar.`,
      contexto: { faltaCentavos: falta.centavos.toString() },
    });
  }
  ```

- **Ciclo do pedido: reserva → captura ou liberação, nunca as duas.** A reserva cobre
  o preço de venda do nível; trocas de provedor no Silver e no Gold não mudam o valor
  reservado do cliente. Captura e liberação só valem para uma reserva aberta, e cada
  uma acontece no máximo uma vez por pedido (restrição única por tipo e referência).

- **Código entregue é venda concluída** (ADR-012, RF-PED-07): quando o código chega,
  captura-se a reserva, mesmo que depois a Meta recuse ou bana o número. Não existe
  estorno automático nesse caso. Sem código na janela, a reserva é liberada
  integralmente (RF-PED-05). O cliente é informado da regra antes de confirmar a
  compra (RF-PED-08).

- **Recarga Pix entre R$ 10,00 e R$ 2.000,00 por recarga** (RF-CAR-02), validada no
  domínio da recarga.

  ```typescript
  const RECARGA_MINIMA = Dinheiro.deCentavos(1_000n);   // RF-CAR-02
  const RECARGA_MAXIMA = Dinheiro.deCentavos(200_000n); // RF-CAR-02
  ```

- **Saldo não expira e não é devolvido em dinheiro** (RF-CAR-07). Não crie rotina de
  expiração nem de saque. Os Termos de Uso precisam ser aceitos antes da primeira
  recarga: registre o aceite (quem, quando, versão dos termos).

- **Ajuste manual e estorno manual só pelo Super Admin, com motivo obrigatório,
  registrados na auditoria** (RF-CAR-09, RF-ADM-03, RF-AUD-01). O estorno nunca passa do
  valor capturado do pedido.

- **Landing é cobrada da carteira no ato da publicação** (RF-LP-02). O livro-caixa não
  tem tipo de débito direto: a proposta é `RESERVA` e `CAPTURA` na mesma transação,
  mas confirme na spec da landing.

- **Idempotência em toda operação de dinheiro:** `Idempotency-Key` na requisição
  (RF-API-06, tabela `chaves_idempotencia`) e restrição única na referência de cada
  lançamento. Repetir a mesma operação devolve o mesmo resultado, sem lançamento novo.

- **Pedido em andamento tem teto:** 30 por organização (RF-PED-10), verificado na mesma
  transação da reserva.

- **Preço de venda por nível vem da configuração do Super Admin** (RF-ADM-01). O valor
  de cada nível está `[NECESSITA CLARIFICAÇÃO: preço de venda de cada nível]`: nunca
  coloque um preço fixo no código nem em seed sem confirmação.

- **Novo SMS no mesmo número** (RF-PED-09): se é gratuito ou cobrado está
  `[NECESSITA CLARIFICAÇÃO]`. Não gere lançamento para ele sem a decisão.

- **Extrato e CSV** (RF-CAR-06) listam lançamentos com filtros, valores formatados só na
  apresentação, datas convertidas para `America/Sao_Paulo` só na saída.

## Testes obrigatórios

- 100% de cobertura em `Dinheiro`, entidades e casos de uso de carteira, reserva,
  captura, liberação, estorno e ajuste (RNF-12).
- Integração com Testcontainers cobrindo: duas reservas simultâneas com saldo para
  uma só (apenas uma passa); captura duplicada (um lançamento só); liberação depois de
  captura (recusada); crédito repetido do mesmo pagamento (RF-CAR-05); saldo derivado
  igual à soma esperada após uma sequência mista.

## Anti-padrões (não faça)

- Coluna de saldo editada diretamente.

  ```typescript
  // errado: saldo mutável, sem trilha, com corrida
  await prisma.carteira.update({ where: { id }, data: { saldo: { decrement: valor } } });
  ```

- `number` com casa decimal para dinheiro (`0.1 + 0.2`), `toFixed` em cálculo ou
  `Number(bigint)`.
- Estornar automaticamente quando a Meta recusa um número com código já entregue.
- `UPDATE` ou `DELETE` em lançamento; correção se faz com novo lançamento.
- Creditar recarga a partir do corpo do webhook sem consultar o Mercado Pago.
- Inventar preço de nível, regra de arredondamento ou cobrança de novo SMS.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RF-CAR-01 a RF-CAR-09, RF-PED-03 a
  RF-PED-10, RF-LP-02, RF-ADM-01, RF-ADM-03, RF-API-06, RF-AUD-01, RNF-12, RNF-13,
  ADR-006, ADR-012, Riscos (Código de Defesa do Consumidor).
- Constituição: `.agents/rules/AGENTS.md` (seções 7 e 9).
- Skills relacionadas: `database`, `pagamentos-mercadopago`, `provedores-roteamento`,
  `landing-verificacao`, `api-publica-webhooks`, `logs-erros`.
