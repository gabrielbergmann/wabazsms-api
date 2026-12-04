---
name: provedores-roteamento
description: >-
  Provedores de números e roteamento do wabazsms-api: porta ProvedorNumerosPorta,
  adaptador único do protocolo sms-activate configurável para sms24h e SVN,
  adaptadores próprios de ChipSMS e OnlineSim, mapeamento de estados, cache de preço e
  disponibilidade com cotação do dólar, estratégias Bronze, Silver e Gold, tentativas,
  taxa de entrega medida, retirada de provedor com falha, alerta de saldo baixo,
  webhooks e consulta periódica de código, mascaramento da chave na URL. Use ao mexer
  em adaptador de provedor, roteador, tentativa, cache de preço, cotação, webhook de
  provedor ou saldo de provedor. Não use para o débito na carteira (skill
  carteira-financeiro).
---

# Provedores e roteamento

## Visão geral

O pedido de número é atendido por fornecedores externos (sms24h, ChipSMS, OnlineSim e
SVN) atrás de uma mesma interface (RF-ROT-01). O roteador escolhe o provedor pela
estratégia do nível (ADR-008) e registra cada tentativa. O cliente nunca vê o nome do
provedor. Chamar provedor real gasta dinheiro: em teste e desenvolvimento, só
adaptador falso.

## Regras (faça)

- **Uma porta para todos os provedores**, com tipos internos. Nenhum status, campo ou
  código do provedor sai do adaptador.

  ```typescript
  // modulos/provedores/aplicacao/portas/provedor-numeros.porta.ts
  export const PROVEDOR_NUMEROS_PORTA = Symbol('PROVEDOR_NUMEROS_PORTA');

  export interface ProvedorNumerosPorta {
    readonly identificador: IdentificadorProvedor; // 'SMS24H' | 'SVN' | 'CHIPSMS' | 'ONLINESIM'
    consultarOferta(): Promise<OfertaProvedor>;     // preço, moeda, disponibilidade, opção premium
    comprarNumero(opcoes: OpcoesCompra): Promise<NumeroComprado>;
    consultarEstado(referenciaExterna: string): Promise<EstadoTentativa>;
    pedirNovoSms(referenciaExterna: string): Promise<void>;
    cancelar(referenciaExterna: string): Promise<void>;
    consultarSaldo(): Promise<Dinheiro>;
  }
  ```

  A lista exata de operações sai da spec, conferida nos guias de cada provedor.

- **sms24h e SVN usam o mesmo adaptador do protocolo sms-activate, configurado por
  instância** (URL base, credencial, particularidades). ChipSMS e OnlineSim têm
  adaptadores próprios. Antes de escrever qualquer chamada, leia o guia do provedor:
  endpoints, parâmetros, respostas, estados e tempos mínimos estão lá, não aqui.

  ```typescript
  // infraestrutura/adaptadores/sms-activate.adaptador.ts
  export class SmsActivateAdaptador implements ProvedorNumerosPorta {
    constructor(
      readonly identificador: 'SMS24H' | 'SVN',
      private readonly config: ConfigSmsActivate, // urlBase, chave cifrada, etc.
      private readonly http: ClienteHttp,
    ) {}
  }
  ```

- **Mapeie o estado do provedor para um estado interno num único lugar** do adaptador,
  validando a resposta com Zod. Resposta desconhecida vira erro de integração logado,
  nunca "sucesso" por padrão.

  ```typescript
  // os valores aceitos vêm do guia do provedor; nunca deduza
  function mapearEstado(bruto: RespostaEstadoProvedor): EstadoTentativa {
    switch (bruto.tipo) {
      case 'aguardando': return { tipo: 'AGUARDANDO_CODIGO' };
      case 'codigo':     return { tipo: 'CODIGO_RECEBIDO', codigoRecebido: bruto.codigo };
      case 'cancelado':  return { tipo: 'CANCELADO' };
    }
  }
  ```

- **Preço e disponibilidade em cache por provedor** (RF-ROT-02), atualizados por job
  (skill `filas-tarefas`), com custos em dólar convertidos para reais pela cotação
  vigente e a cotação guardada junto do custo (ADR-006). A fonte da cotação, o TTL do
  cache e a regra de arredondamento não estão no PRD: leia de configuração e, se a spec
  não definir, pergunte. O roteador nunca chama o provedor para decidir; lê o cache.

- **Estratégias por nível (ADR-008), cada uma numa classe:**
  - **Bronze** (RF-ROT-03): provedor disponível mais barato; uma única tentativa.
  - **Silver** (RF-ROT-04): mais barato; se a tentativa falhar dentro da janela, troca
    automaticamente de provedor. Máximo de tentativas:
    `[NECESSITA CLARIFICAÇÃO: número máximo de tentativas do Silver]`.
  - **Gold** (RF-ROT-05): maior taxa de entrega medida; usa a opção premium quando o
    provedor oferecer; troca de provedor se falhar. Máximo de tentativas:
    `[NECESSITA CLARIFICAÇÃO: número máximo de tentativas do Gold]`.

  Os máximos ficam em configuração sem valor padrão inventado: enquanto não houver
  decisão, pergunte ao Gabriel antes de implementar.

  ```typescript
  export interface EstrategiaRoteamento {
    escolherProximo(ofertas: OfertaProvedor[], historico: Tentativa[]): ProvedorEscolhido | null;
  }

  export class EstrategiaBronze implements EstrategiaRoteamento {
    escolherProximo(ofertas: OfertaProvedor[], historico: Tentativa[]) {
      if (historico.length > 0) return null; // uma única tentativa (RF-ROT-03)
      return maisBarato(ofertas.filter(ehDisponivel));
    }
  }
  ```

- **A janela do pedido** (tempo máximo esperando o código) está
  `[NECESSITA CLARIFICAÇÃO: duração da janela exibida ao cliente; provedores trabalham
  com 15 a 20 minutos]`. Leia de configuração; não fixe valor.

- **Registre toda tentativa** (RF-ROT-06): provedor, operadora, custo com cotação,
  tempo até o código, sucesso ou falha. A taxa de entrega por provedor é calculada
  desses registros e alimenta o Gold. O período de cálculo da taxa não está no PRD;
  defina na spec.

- **Código chega por webhook quando o provedor tem, e por consulta periódica quando não
  tem** (RF-ROT-07). Qual provedor tem webhook e como ele é assinado está no guia de
  cada um e no comparativo. Regras do webhook de entrada:
  - ChipSMS (webhook assinado): valide a assinatura conforme o guia, em tempo constante
    (RNF-07).
  - OnlineSim (webhook sem assinatura): URL com token secreto; o webhook é só um aviso,
    e o código é confirmado na API do provedor antes de usar (RF-ROT-08).
  - Webhook e consulta periódica chamam o mesmo caso de uso (`RegistrarCodigoCasoDeUso`),
    idempotente: código repetido não gera segunda captura.

- **Cancelamento respeita o tempo mínimo de cada provedor** (RF-PED-06); o tempo vem do
  guia do provedor e da configuração do adaptador.

- **Retire temporariamente do roteamento o provedor que falha repetidamente ou fica sem
  saldo** (RF-ROT-09). O limiar de "repetidamente" e o tempo de retirada não estão no
  PRD: configuração + pergunta.
- **Alerte o Super Admin quando o saldo de um provedor ficar abaixo de R$ 100,00 ou
  equivalente** (RF-ROT-10), uma vez por cruzamento do limite, sem repetir a cada
  consulta.
- **Super Admin ativa, desativa e prioriza provedores e vê o saldo** (RF-ROT-11);
  credenciais de provedor ficam cifradas com AES-256-GCM (RNF-05).
- **OnlineSim não devolve o valor automaticamente quando o SMS não chega** (PRD,
  Riscos): ela só entra no roteamento depois da confirmação com o fornecedor. Meça o
  prejuízo por provedor.
- **Nunca logue URL, query ou cabeçalho com credencial.** O sms24h leva a chave de API na
  URL: mascare a URL inteira no log e use sempre HTTPS (PRD, Riscos).

  ```typescript
  this.logger.info({ provedor: 'SMS24H', operacao: 'comprarNumero', duracaoMs }, 'chamada ao provedor');
  ```

- **Teste com adaptador falso** que implementa a porta. Teste do adaptador real usa
  respostas gravadas a partir dos exemplos do guia, com o cliente HTTP falso. Nunca
  chame o provedor real, nem "só para ver a resposta".

## Anti-padrões (não faça)

- Status do provedor vazando para o domínio.

  ```typescript
  // errado: pedido conhece o protocolo do fornecedor
  if (resposta.startsWith('STATUS_')) pedido.status = resposta;
  ```

- Inventar endpoint, parâmetro ou estado do provedor sem o guia.
- Consultar preço no provedor a cada pedido em vez de usar o cache (estoura RNF-02).
- Confiar no código vindo de webhook sem assinatura.
- Fixar número de tentativas, janela ou limiar de retirada no código.
- Expor ao cliente qual provedor atendeu o pedido (ADR-008).
- `logger.info({ url })` com a chave do sms24h na query.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RF-ROT-01 a RF-ROT-11, RF-PED-03 a
  RF-PED-09, RNF-02, RNF-05, RNF-07, ADR-006, ADR-008, ADR-013, Riscos.
- Guias: `../wabazsms-docs/guias/integracoes/sms24h.md`,
  `../wabazsms-docs/guias/integracoes/sms-verification-number.md`,
  `../wabazsms-docs/guias/integracoes/chipsms.md`,
  `../wabazsms-docs/guias/integracoes/onlinesim.md`,
  `../wabazsms-docs/guias/integracoes/provedores-comparativo.md`.
- Constituição: `.agents/rules/AGENTS.md` (seção 4: proibido chamar provedor real).
- Skills relacionadas: `carteira-financeiro`, `filas-tarefas`, `seguranca`,
  `logs-erros`, `arquitetura`.
