---
name: logs-erros
description: >-
  Erros e logs do wabazsms-api: classe ErroDominio com codigo estável e
  mensagemUsuario, catálogo de códigos por módulo, filtro global que gera Problem
  Details (RFC 9457) com codigo e rastreio, mensagens amigáveis em português com
  exemplos bons e ruins, código de rastreio, logs JSON com Pino, campos obrigatórios,
  redação de dados sensíveis e o que nunca logar. Use ao lançar ou tratar erro, criar
  código de erro, escrever mensagem para o usuário, mexer no filtro de exceções ou
  escrever log. Não use para configuração da biblioteca de log (skill
  tecnologias/pino).
---

# Logs e erros

## Visão geral

O usuário sempre recebe uma mensagem amigável em português, que diz o que corrigir, e
um código de rastreio; o detalhe técnico vai só para o log (RNF-11, ADR-017). O log é
JSON estruturado, correlacionável pelo `requestId`, e nunca carrega segredo nem dado
pessoal (RNF-10).

## Regras (faça)

- **Erro de negócio é `ErroDominio`**, de `compartilhado/dominio`, sem dependência de
  HTTP. O `tipo` diz a categoria; o filtro escolhe o status HTTP.

  ```typescript
  export type TipoErro =
    | 'VALIDACAO' | 'NAO_AUTENTICADO' | 'PROIBIDO' | 'NAO_ENCONTRADO'
    | 'CONFLITO' | 'REGRA_NEGOCIO' | 'LIMITE_EXCEDIDO' | 'INTEGRACAO';

  export class ErroDominio extends Error {
    readonly codigo: string;
    readonly tipo: TipoErro;
    readonly mensagemUsuario: string;
    readonly contexto: Record<string, unknown>; // só para o log

    constructor(dados: { codigo: string; tipo: TipoErro; mensagemUsuario: string; contexto?: Record<string, unknown> }) {
      super(dados.codigo);
      this.codigo = dados.codigo;
      this.tipo = dados.tipo;
      this.mensagemUsuario = dados.mensagemUsuario;
      this.contexto = dados.contexto ?? {};
    }
  }
  ```

- **Catálogo por módulo em `dominio/<assunto>.erros.ts`**, com fábricas nomeadas. Código
  em UPPER_SNAKE com prefixo do módulo, estável para sempre (o app e os integradores
  dependem dele).

  ```typescript
  // carteira/dominio/carteira.erros.ts
  export const CarteiraErros = {
    saldoInsuficiente: (falta: Dinheiro) => new ErroDominio({
      codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `Saldo insuficiente. Recarregue pelo menos ${formatarReais(falta)} para continuar.`,
      contexto: { faltaCentavos: falta.centavos.toString() },
    }),
    recargaForaDoLimite: () => new ErroDominio({
      codigo: 'CARTEIRA_RECARGA_FORA_DO_LIMITE',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'A recarga precisa ser de R$ 10,00 a R$ 2.000,00. Ajuste o valor e tente de novo.',
    }),
  };
  ```

  Exemplos de códigos que os requisitos pedem: `CARTEIRA_SALDO_INSUFICIENTE`
  (RF-CAR-08), `PEDIDO_LIMITE_EM_ANDAMENTO` (RF-PED-10),
  `IDENTIDADE_EMAIL_NAO_CONFIRMADO` (RF-AUT-06), `ORGANIZACAO_SEM_ADMIN_ATIVO`
  (RF-ORG-05), `IDENTIDADE_SEGUNDO_FATOR_OBRIGATORIO` (RF-AUT-09). Antes de criar um
  código, procure se já existe um equivalente.

- **Filtro global converte tudo em Problem Details (RFC 9457)**, com `codigo` e
  `rastreio` como extensões, `Content-Type: application/problem+json`. Erro
  desconhecido vira 500 com mensagem genérica; o stack vai só para o log.

  | `tipo` | HTTP |
  |---|---|
  | `VALIDACAO` | 400 (ou 422, conforme a spec de fundação) |
  | `NAO_AUTENTICADO` | 401 |
  | `PROIBIDO` | 403 |
  | `NAO_ENCONTRADO` | 404 |
  | `CONFLITO` | 409 |
  | `REGRA_NEGOCIO` | 422 |
  | `LIMITE_EXCEDIDO` | 429 |
  | `INTEGRACAO` | 502 ou 503 |

  ```json
  {
    "type": "about:blank",
    "title": "Saldo insuficiente",
    "status": 422,
    "detail": "Saldo insuficiente. Recarregue pelo menos R$ 5,00 para continuar.",
    "instance": "/v1/pedidos",
    "codigo": "CARTEIRA_SALDO_INSUFICIENTE",
    "rastreio": "0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61"
  }
  ```

  O mapa de status acima e o valor de `type` (URI por código, que depende do domínio
  da API ainda em aberto) são fixados na spec de fundação; siga o que estiver no código.

- **Erro de validação do Zod** também sai como Problem Details, com a lista de campos e
  uma mensagem por campo que diz o que corrigir, sem ecoar o valor enviado.
- **Código de rastreio = `requestId`** da requisição (gerado na entrada ou aceito de um
  cabeçalho confiável), presente em todo log daquela requisição e na resposta de erro.
  Em job, use o id do job e o `requestId` de origem quando houver.
- **Mensagem para o usuário:** português claro, diz o que aconteceu e o que fazer, sem
  culpar a pessoa, sem jargão e sem detalhe interno (provedor, SQL, stack, nome de
  classe, resposta de parceiro).

  | Ruim | Boa |
  |---|---|
  | `Insufficient balance` | Saldo insuficiente. Recarregue pelo menos R$ 5,00 para continuar. |
  | `Você digitou o CPF errado.` | Confira o CPF: os dígitos não batem. |
  | `PrismaClientKnownRequestError P2002` | Esta operação já foi registrada. Atualize a página para ver o resultado. |
  | `Erro no provedor X: sem estoque` | Não há números disponíveis neste nível agora. Tente de novo em alguns minutos ou escolha outro nível. |
  | `(#100) Invalid parameter` | A Meta não aceitou este número na sua WABA. Confira o nome de exibição e tente de novo. |
  | `Erro inesperado.` | Algo deu errado do nosso lado. Tente de novo; se continuar, fale com o suporte e informe o código de rastreio. |

  Acentuação: identificadores e mensagens de log ficam sem acento (constituição,
  seção 1); a `mensagemUsuario` é texto do produto e aparece com acentuação correta
  nos exemplos. Se o código já seguir outro padrão, siga o código e pergunte.

- **Log é JSON (Pino) com campos obrigatórios** `requestId`, `usuarioId` e
  `organizacaoId` (RNF-10), injetados pelo contexto da requisição, mais `modulo` e o
  evento. Mensagem curta e fixa; dados variáveis nos campos.

  ```typescript
  this.logger.info({ pedidoId, nivel, provedor, duracaoMs }, 'numero obtido');
  this.logger.error({ err: erro, recargaId, statusMercadoPago: resposta.status }, 'falha ao criar cobranca pix');
  ```

- **Redação configurada no logger**, não lembrada a cada chamada: cabeçalhos
  `authorization`, `cookie` e `set-cookie`, e campos como `senha`, `token`,
  `segredo`, `chave`, `cpf`, `cnpj`, `documento`, `codigoRecebido`, `textoSms`, `pin`.
  Por isso o código do SMS se chama `codigoRecebido`, nunca `codigo` (que é o código de
  erro e precisa aparecer no log).
- **Erro de integração loga o detalhe do parceiro** (status, código de erro dele,
  duração) sem URL com credencial; o sms24h leva a chave na URL, então a URL inteira é
  mascarada.
- **Níveis:** `error` para falha que exige ação, `warn` para situação anômala tratada
  (webhook com assinatura inválida, provedor retirado do roteamento), `info` para fatos
  de negócio, `debug` desligado em produção.

## O que nunca logar

Senha, hash de senha, token (sessão, Meta, Google, Mercado Pago, convite, redefinição),
chave de API, segredo de webhook, chave mestra, segredo TOTP, código de recuperação,
CPF, CNPJ, código recebido, texto do SMS, PIN, corpo inteiro de requisição ou de
resposta de parceiro, URL com credencial.

## Anti-padrões (não faça)

- Mensagem técnica para o usuário ou `catch` que engole o erro.

  ```typescript
  // errado
  try { await this.gateway.criarCobranca(dados); }
  catch (e) { throw new BadRequestException(e.message); } // vaza detalhe do parceiro

  try { await this.webhooks.enviar(evento); } catch {} // engole a falha
  ```

- `HttpException` do NestJS lançada no domínio ou na aplicação.
- `console.log` ou log em texto livre com interpolação de dados.
- Renomear um `codigo` já publicado.
- Logar o objeto da requisição ou da resposta inteiro.
- Mensagem que culpa o usuário de forma rude ("Você errou", "inválido!").

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — RNF-10, RNF-11, ADR-017, RF-CAR-08,
  RF-PED-10, RF-META-07, Riscos (chave do sms24h na URL).
- Constituição: `.agents/rules/AGENTS.md` (seções 1, 3 e 10).
- Guias: `../wabazsms-docs/guias/tecnologias/pino.md`,
  `../wabazsms-docs/guias/tecnologias/nestjs.md`,
  `../wabazsms-docs/guias/tecnologias/zod.md`.
- Referência externa: RFC 9457 (Problem Details for HTTP APIs).
- Skills relacionadas: `seguranca`, `arquitetura`, `convencoes`, `tecnologias/pino`.
