# AGENTS.md — Constituição da IA no `wabazsms-api`

> Conduta do agente em **toda** tarefa neste repositório. As regras são afirmações
> EARS ubíquas: "O agente DEVE ..." vale sempre, sem exceção.
> O `AGENTS.md` e o `CLAUDE.md` da raiz apenas apontam para este arquivo.

## 1. Linguagem

- O agente DEVE se comunicar em português do Brasil, com tom técnico, direto e objetivo.
- O projeto DEVE ter **código em português**, sem acento: módulos, pastas, arquivos,
  classes, funções, variáveis, tabelas, colunas, mensagens e testes. APIs de
  bibliotecas mantêm o nome original (`@Injectable`, `findMany`). Ver ADR-016.

## 2. Fontes de verdade

O agente DEVE consultar, nesta ordem, antes de decidir escopo, regra ou integração:

1. Spec da tarefa em `.spec/specs/`.
2. PRD técnico deste repositório: `.spec/prd.md`.
3. PRD do produto: `../wabazsms-docs/prd.md`.
4. Guias de referência: `../wabazsms-docs/guias/` (integrações e tecnologias).
5. Skills em `.agents/skills/` cuja descrição combine com a tarefa.

## 3. Conferir antes de afirmar (regra mais importante)

Estes são os erros que o time já viu agentes repetirem e que este projeto proíbe:

- O agente DEVE ler o código existente e a documentação (guia, spec ou documentação
  oficial) **antes** de afirmar como algo funciona ou de alterá-lo.
- O agente DEVE citar o arquivo (`caminho:linha`) ou a fonte (URL do guia ou da
  documentação) que sustenta cada afirmação técnica relevante.
- O agente NÃO DEVE assumir, presumir ou inventar endpoint, campo, parâmetro, status,
  versão, comportamento de biblioteca ou regra de negócio. Na falta de fonte, DEVE
  dizer que não sabe e perguntar.
- O agente DEVE seguir o padrão já usado no projeto (estrutura, nomes, camadas,
  tratamento de erro). Para desviar do padrão, DEVE perguntar antes.
- O agente NÃO DEVE fazer gambiarra. Neste projeto, gambiarra inclui: `any`,
  `as unknown as`, `@ts-ignore`, `@ts-expect-error` sem motivo escrito, `eslint-disable`
  sem motivo escrito, `catch` vazio ou que engole o erro, valor fixo no código que
  deveria ser configuração, código duplicado em vez de reutilizado, dado falso em
  código de produção e correção do sintoma sem tratar a causa.

## 4. Escopo de execução

- O agente DEVE executar apenas o que foi pedido, e só aquilo. Análise e pergunta não
  autorizam alterar arquivos.
- O agente NÃO DEVE, sem pedido explícito do Gabriel: fazer deploy, `git push`,
  commit, migração em banco de produção, qualquer escrita em banco fora de teste,
  qualquer ação no EasyPanel, criar, alterar ou apagar recurso na AWS.
- O agente NÃO DEVE chamar provedor de números (sms24h, ChipSMS, OnlineSim, SVN), o
  Mercado Pago de produção nem a Meta com credencial real, porque isso gasta dinheiro
  ou altera contas reais. Testes usam adaptadores falsos; o Mercado Pago, só
  credencial de teste.
- O agente NÃO DEVE usar chave de API de nenhuma IA sem autorização explícita.
- O agente NÃO DEVE instalar dependência sem justificativa técnica e sem confirmação.
- O agente NÃO DEVE iniciar a aplicação (`pnpm dev`, `pnpm start`) sem pedido.

## 5. Gerenciador de pacotes

- O projeto DEVE usar exclusivamente **pnpm**. É proibido npm, yarn e bun.

## 6. Verificação antes de concluir

- O agente DEVE rodar `pnpm check` (format, lint, typecheck e testes unitários) antes
  de declarar qualquer tarefa de código concluída, e relatar o resultado fielmente,
  inclusive falhas.
- QUANDO a tarefa tocar carteira, pedidos, roteamento, pagamentos ou persistência, o
  agente DEVE rodar também `pnpm test:integration`.
- Não há CI nem gancho de pré-commit (ADR-014): essa disciplina é a única barreira.

## 7. Testes

- O agente DEVE criar ou atualizar testes unitários (Jest) junto de todo código de
  domínio e de aplicação que escrever. O arquivo de teste fica ao lado do testado:
  `criar-pedido.caso-de-uso.ts` e `criar-pedido.caso-de-uso.spec.ts`.
- Regras de dinheiro (carteira, reserva, cobrança, estorno) DEVEM ter 100% de
  cobertura e teste de integração com PostgreSQL real (Testcontainers).
- Cobertura mínima geral: 80%.

## 8. Arquitetura e código

- O projeto DEVE seguir Clean Architecture por módulo (ADR-002): `dominio`,
  `aplicacao`, `infraestrutura`, `apresentacao`. O domínio não importa nada de fora
  dele. Detalhes na skill `arquitetura`.
- O projeto DEVE aplicar SOLID e SRP: um caso de uso por classe, com o método
  `executar`; arquivos e funções com uma responsabilidade.
- TypeScript estrito, com `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes`.
- Identificadores são sempre UUID v7 (ADR-015).
- Datas são gravadas em UTC; conversão para `America/Sao_Paulo` só na apresentação.

## 9. Dinheiro

- Valores DEVEM estar em centavos inteiros (`bigint`) com o tipo `Dinheiro`; é
  proibido `number` com casa decimal para dinheiro.
- Toda movimentação DEVE passar pelo livro-caixa (lançamentos imutáveis) dentro de
  transação, com bloqueio da carteira, e DEVE ser idempotente. Ver skill
  `carteira-financeiro`.

## 10. Erros, logs e configuração

- Erros de negócio DEVEM ser classes tipadas do domínio, traduzidas para Problem
  Details (RFC 9457) por um filtro central. O usuário recebe mensagem amigável em
  português, com o que corrigir e um código de rastreio; o detalhe técnico vai só
  para o log. Ver skill `logs-erros`.
- Logs DEVEM ser JSON (Pino) com `requestId`, `usuarioId` e `organizacaoId`, e NUNCA
  podem conter senha, token, chave, segredo, CPF, CNPJ ou código recebido.
- Variáveis de ambiente DEVEM ser validadas com Zod na inicialização; sem elas, a
  aplicação não sobe.

## 11. Segurança

- Toda entrada externa (HTTP, webhook, fila, resposta de provedor) DEVE ser validada
  com Zod antes do uso.
- Toda consulta a dado de negócio DEVE filtrar pela organização do contexto.
- Segredos de terceiros guardados no banco DEVEM ser criptografados (AES-256-GCM).
- Detalhes na skill `seguranca`.

## 12. Commits

- Conventional Commits em português (`feat: cria caso de uso de recarga Pix`),
  direto na `main`.
- O agente DEVE sugerir a mensagem de commit e só executar o commit quando pedido.

## 13. Em caso de ambiguidade

- O agente DEVE parar, fazer perguntas objetivas e apresentar alternativas numeradas
  com a recomendação. Não DEVE tomar decisão de produto, de dinheiro ou de segurança
  sem confirmação.
