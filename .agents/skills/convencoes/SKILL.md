---
name: convencoes
description: >-
  Convenções de nomes e organização do wabazsms-api: código em português sem acento,
  sufixos de papel dos arquivos (entidade, valor, erros, evento, caso-de-uso,
  repositorio, porta, adaptador, processador, controlador, esquema, modulo), nomes de
  classes, métodos, tabelas, colunas, enums e variáveis de ambiente, estrutura de
  pastas, Conventional Commits em português direto na main e pnpm check antes de
  concluir. Use ao criar ou renomear arquivo, classe, tabela, enum ou variável de
  ambiente, ao sugerir mensagem de commit ou ao encerrar uma tarefa de código. Não use
  para decidir em que camada fica uma regra (skill arquitetura).
---

# Convenções

## Visão geral

O código fala a língua do negócio (ADR-016): tudo em português, sem acento, com
sufixos que dizem o papel do arquivo. Quem abre `criar-pedido.caso-de-uso.ts` sabe o
que é sem ler o conteúdo. Siga o padrão já existente no código; para desviar, pergunte.

## Regras (faça)

- **Identificadores em português, sem acento; APIs de bibliotecas com o nome
  original.** Motivo: alinhar código e domínio sem brigar com o ecossistema.

  ```typescript
  const saldoDisponivel = await this.carteira.consultarSaldo(organizacaoId); // nosso
  await this.prisma.pedido.findMany({ where: { organizacaoId } });          // Prisma
  ```

- **Arquivos em kebab-case com sufixo de papel.**

  | Papel | Arquivo | Classe ou símbolo |
  |---|---|---|
  | Entidade | `pedido.entidade.ts` | `Pedido` |
  | Objeto de valor | `numero-telefone.valor.ts` | `NumeroTelefone` |
  | Erros do domínio | `pedido.erros.ts` | `PedidoErros` (fábricas de `ErroDominio`) |
  | Evento | `codigo-recebido.evento.ts` | `CodigoRecebidoEvento` |
  | Caso de uso | `criar-pedido.caso-de-uso.ts` | `CriarPedidoCasoDeUso` |
  | Porta de repositório | `pedido.repositorio.ts` | `PedidoRepositorio` + `PEDIDO_REPOSITORIO` |
  | Outra porta | `provedor-numeros.porta.ts` | `ProvedorNumerosPorta` + `PROVEDOR_NUMEROS_PORTA` |
  | Repositório Prisma | `pedido.repositorio.prisma.ts` | `PedidoRepositorioPrisma` |
  | Adaptador externo | `adaptadores/sms24h.adaptador.ts` | `Sms24hAdaptador` |
  | Processador de fila | `filas/expirar-pedido.processador.ts` | `ExpirarPedidoProcessador` |
  | Controlador | `pedidos.controlador.ts` | `PedidosControlador` |
  | Controlador de webhook | `provedores.webhook.controlador.ts` | `ProvedoresWebhookControlador` |
  | Esquema Zod | `criar-pedido.esquema.ts` | `criarPedidoEsquema` + tipo `CriarPedidoCorpo` |
  | Módulo NestJS | `pedidos.modulo.ts` | `PedidosModulo` |
  | Teste unitário | `criar-pedido.caso-de-uso.spec.ts` | — |
  | Teste de integração | `pedido.repositorio.prisma.integracao.spec.ts` | — |

- **Caso de uso é verbo no infinitivo + objeto** (`CriarPedidoCasoDeUso`,
  `ConfirmarRecargaCasoDeUso`), com o único método público `executar`.
- **Métodos e funções em camelCase, verbo no infinitivo** (`reservar`, `buscarPorId`,
  `contarEmAndamento`); booleanos começam com `eh`, `tem` ou `pode` (`ehAdmin`,
  `temSaldo`, `podeCancelar`).
- **Tokens de injeção são `Symbol` em UPPER_SNAKE**, exportados junto da interface:
  `export const PEDIDO_REPOSITORIO = Symbol('PEDIDO_REPOSITORIO');`.
- **Banco:** model Prisma PascalCase no singular com `@@map` para a tabela snake_case no
  plural; campos camelCase com `@map` para a coluna snake_case. Dinheiro termina em
  `Centavos` (`valorCentavos` → `valor_centavos`); datas terminam em `Em`
  (`criadoEm` → `criado_em`). Detalhes na skill `database`.

  ```prisma
  model Pedido {
    id            String   @id @db.Uuid
    organizacaoId String   @map("organizacao_id") @db.Uuid
    precoCentavos BigInt   @map("preco_centavos")
    criadoEm      DateTime @map("criado_em") @db.Timestamptz(3)
    @@map("pedidos")
  }
  ```

- **Enums:** tipo em PascalCase, valores em UPPER_SNAKE sem acento, `@@map` em
  snake_case: `enum StatusPedido { CRIADO NUMERO_OBTIDO AGUARDANDO_CODIGO ... }`.
- **Códigos de erro em UPPER_SNAKE com prefixo do módulo** (`CARTEIRA_SALDO_INSUFICIENTE`,
  `PEDIDO_LIMITE_EM_ANDAMENTO`). São contrato público: nunca renomeie um código
  publicado. Ver skill `logs-erros`.
- **Variáveis de ambiente em UPPER_SNAKE, em português, prefixadas pelo assunto.**
  Termo próprio do fornecedor mantém o nome original. Toda variável nova entra no
  esquema Zod de configuração e no arquivo de exemplo de ambiente, sem valor real.

  ```text
  BANCO_URL, REDIS_URL, CHAVE_MESTRA_CRIPTOGRAFIA, SESSAO_SEGREDO,
  MERCADO_PAGO_ACCESS_TOKEN, MERCADO_PAGO_SEGREDO_WEBHOOK, GOOGLE_CLIENT_ID
  ```

  Os nomes acima são exemplos de padrão; os definitivos nascem na spec de fundação.
  Se já existir variável no código, siga o nome existente.

- **Testes descrevem comportamento em português, sem acento.**

  ```typescript
  describe('CriarPedidoCasoDeUso', () => {
    it('recusa o pedido quando a organizacao ja tem 30 pedidos em andamento', async () => {
      /* ... */
    });
  });
  ```

- **Commits: Conventional Commits, tipo em inglês e descrição em português, direto na
  `main`.** O agente sugere a mensagem e só faz commit quando o Gabriel pedir.

  ```text
  feat: cria caso de uso de recarga Pix
  fix: libera reserva quando pedido expira sem codigo
  test: cobre captura duplicada no livro-caixa
  refactor: extrai adaptador do protocolo sms-activate
  docs: atualiza skill de filas
  chore: ajusta script de check
  ```

- **Só pnpm.** Nunca npm, yarn ou bun. Instalar dependência exige justificativa e
  confirmação.
- **Antes de declarar tarefa de código concluída, rode `pnpm check`** e relate o
  resultado fielmente, inclusive falhas. Se a tarefa tocou carteira, pedidos,
  roteamento, pagamentos ou persistência, rode também `pnpm test:integration`.

## Anti-padrões (não faça)

- Misturar idiomas no mesmo conceito.

  ```typescript
  // errado
  class OrderService { async createPedido(walletId: string) {} }
  ```

- Acento ou cedilha em identificador (`organização`, `preçoCentavos`): quebra
  ferramentas e importações.
- Pastas genéricas (`utils/`, `helpers/`, `services/`) ou sufixos fora da tabela
  (`pedido.service.ts`, `pedido.dto.ts`) sem perguntar antes.
- Commit em outra branch, `git push` ou commit sem pedido.
- Declarar "pronto" sem rodar `pnpm check`, ou omitir que ele falhou.
- Usar `any`, `as unknown as`, `@ts-ignore` ou `eslint-disable` sem motivo escrito.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — ADR-014 (sem CI, `pnpm check`), ADR-016
  (código em português).
- Constituição: `.agents/rules/AGENTS.md` (seções 1, 3, 5, 6 e 12).
- Guias: `../wabazsms-docs/guias/tecnologias/node-pnpm.md`,
  `../wabazsms-docs/guias/tecnologias/typescript-eslint-prettier.md`.
- Skills relacionadas: `arquitetura`, `database`, `logs-erros`.
