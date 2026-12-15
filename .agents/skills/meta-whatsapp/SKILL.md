---
name: meta-whatsapp
description: >-
  Integração do wabazsms-api com a Meta: conexão de BMs pelo Login do Facebook para
  Empresas do app da Cronn, tokens criptografados que nunca vão ao app, sincronização de BMs, WABAs,
  números, status, qualidade e limites, ativação do número comprado numa WABA com
  repasse automático do código, PIN de duas etapas, erros da Meta traduzidos em
  linguagem simples, reautorização e desconexão. Use ao mexer no módulo meta, em BM,
  WABA, login da Meta, Graph API, WhatsApp Cloud API, ativação na WABA ou registro
  de número. Não use para comprar o número no provedor (skill provedores-roteamento).
---

# Meta e WhatsApp

## Visão geral

O cliente pode conectar a sua BM pelo app da Meta da Cronn (RF-META-01) e, ao comprar
um número, ativá-lo direto numa WABA sem copiar o código (RF-META-05 e RF-META-06). A
Meta é sistema externo com conta real: chamada com credencial real altera conta de
cliente, então em teste só existe adaptador falso.

## Regras (faça)

- **Leia o guia antes de qualquer chamada.** Endpoints, versão da Graph API, campos,
  permissões, fluxo de login, limites e códigos de erro estão em
  `../wabazsms-docs/guias/integracoes/meta-whatsapp.md`. Não deduza endpoint nem
  campo; se o guia não cobrir, pergunte.

- **Toda chamada à Meta passa por uma porta** (`MetaPorta`, `meta/aplicacao/portas/`)
  com adaptador em `infraestrutura/adaptadores/meta.adaptador.ts`. A versão da Graph
  API vem de configuração.

  ```typescript
  export interface MetaPorta {
    trocarCodigoPorToken(codigo: string): Promise<TokenMeta>;
    listarWabas(token: TokenMeta, bmId: string): Promise<WabaMeta[]>;
    adicionarNumero(token: TokenMeta, wabaId: string, dados: NovoNumeroWaba): Promise<NumeroWabaMeta>;
    pedirCodigo(token: TokenMeta, numeroId: string): Promise<void>;
    confirmarCodigo(token: TokenMeta, numeroId: string, codigoRecebido: string): Promise<void>;
    registrarNumero(token: TokenMeta, numeroId: string, pin: string): Promise<void>;
  }
  ```

  As operações acima ilustram as etapas do RF-META-06; os nomes e parâmetros reais
  saem da spec, conferidos no guia.

- **Tokens da Meta são cifrados com AES-256-GCM e nunca saem da API** (RF-META-02,
  RNF-05). O app recebe só o estado da conexão. Desconectar a BM apaga os tokens
  (RF-META-04), e a ação vai para a auditoria (RF-AUD-01).

  ```typescript
  await this.bms.salvar(Bm.conectar({ organizacaoId, bmId, token: this.cifrador.cifrar(token.valor) }));
  ```

- **Só o Admin conecta e desconecta BM** (matriz de permissões).

- **Sincronize BMs, WABAs, números, status, qualidade e limites** (RF-META-03) por job
  (skill `filas-tarefas`), gravando o que a Meta devolve. Os limites só são exibidos;
  pedir aumento de limite à Meta está fora do escopo. A frequência da sincronização não
  está no PRD: defina na spec.

- **Ativação na WABA é uma máquina de estados persistida**, porque depende do código do
  provedor chegar e de várias chamadas à Meta (RF-META-06):
  1. adicionar o número na WABA com o nome de exibição informado (RF-META-05);
  2. pedir à Meta o envio do código por SMS;
  3. aguardar o código do provedor (o mesmo fluxo do pedido);
  4. confirmar o código na Meta;
  5. registrar o número com o PIN de verificação em duas etapas.

  Cada etapa grava o estado e o horário em `ativacoes_waba`, roda em job idempotente e
  pode ser retomada do ponto em que parou.

  ```typescript
  export type EtapaAtivacao =
    | 'NUMERO_ADICIONADO' | 'CODIGO_SOLICITADO' | 'CODIGO_RECEBIDO'
    | 'CODIGO_CONFIRMADO' | 'REGISTRADO' | 'FALHOU';
  ```

- **PIN de duas etapas está em aberto:**
  `[NECESSITA CLARIFICAÇÃO: o PIN é definido pelo cliente ou gerado pela plataforma?
  Ele é guardado (criptografado) ou só exibido uma vez?]`. Não implemente a etapa 5
  sem a decisão; pergunte. Se a decisão for guardar, o PIN segue a regra de segredo
  (AES-256-GCM, nunca em log).

- **Erro da Meta vira mensagem simples** (RF-META-07). O adaptador traduz o erro da Meta
  para um `ErroDominio` com `codigo` estável e `mensagemUsuario` que diz o que fazer; o
  código e a mensagem originais da Meta vão só para o log. O catálogo de erros da Meta
  vem do guia.

  ```typescript
  throw new ErroDominio({
    codigo: 'META_NUMERO_RECUSADO',
    tipo: 'INTEGRACAO',
    mensagemUsuario: 'A Meta não aceitou este número na sua WABA. Confira o nome de exibição e tente de novo.',
    contexto: { etapa: 'NUMERO_ADICIONADO', erroMeta: erro.codigo },
  });
  ```

- **Código já entregue continua sendo venda concluída** (RF-META-07, RF-PED-07,
  ADR-012): se a Meta recusar uma etapa depois do código ter chegado, o pedido é
  cobrado normalmente. Falha antes do código segue o fluxo normal do pedido.

- **Reautorização** (RF-META-08): quando a Meta indicar que a BM precisa ser
  reautorizada, marque a BM, avise o Admin (notificação no app, RF-NOT-02) e bloqueie
  novas ativações nela até a reautorização. Ativações em curso param na etapa atual.

- **Ativar na WABA exige perfil Admin ou Operador** (matriz) e uma WABA conectada da
  própria organização (RF-META-05). Valide que a WABA pertence ao `organizacaoId` do
  contexto.

- **Teste com `MetaPorta` falsa**, cobrindo cada etapa, falha em cada etapa,
  reautorização e repetição de job.

## Anti-padrões (não faça)

- Devolver token ao app ou logar o token.

  ```typescript
  // errado
  return { bmId, token: bm.token };
  this.logger.info({ token }, 'token recebido');
  ```

- Fazer as cinco etapas da ativação numa única requisição HTTP síncrona: o código do
  provedor pode levar minutos e o processo pode cair no meio.
- Mostrar ao usuário a mensagem crua da Meta (`(#100) Invalid parameter`).
- Estornar o pedido porque a Meta recusou depois do código entregue.
- Escolher sozinho a regra do PIN.
- Chamar a Graph API real em teste ou "só para conferir".

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RF-META-01 a RF-META-08, RF-PED-07,
  RF-NOT-02, RF-AUD-01, RNF-05, ADR-012, Matriz de permissões, Riscos (número
  descartável e PIN).
- Guia: `../wabazsms-docs/guias/integracoes/meta-whatsapp.md`.
- Constituição: `.agents/rules/AGENTS.md` (seção 4: proibido chamar a Meta com
  credencial real).
- Skills relacionadas: `seguranca`, `filas-tarefas`, `logs-erros`,
  `provedores-roteamento`, `carteira-financeiro`.
