---
name: jest
description: >-
  Padrões de testes com Jest 30 e @swc/jest na API do WabazSMS (NestJS 12 em
  CommonJS): projetos unitario e integracao, nomes .spec.ts e .integracao.spec.ts ao
  lado do código, portas falsas, cobertura mínima de 80% e 100% nas regras de
  dinheiro, scripts test e test:integration. Use ao escrever ou corrigir testes,
  configurar jest.config.js ou .swcrc, mockar portas, medir cobertura ou rodar pnpm
  check. Palavras-gatilho: jest, teste, spec, mock, jest.fn, cobertura, coverage,
  coverageThreshold, swc, ts-jest. Não use para subir containers de teste (skill
  testcontainers).
---

# Jest

## Visão geral

Jest 30 com `@swc/jest` (receita oficial do NestJS para projeto CommonJS). Unitários
rodam no `pnpm check`; integração em `pnpm test:integration`. Guia:
`../wabazsms-docs/guias/tecnologias/jest.md`.

## Regras (faça)

- Arquivo de teste **ao lado** do testado: `expirar-pedido.caso-de-uso.ts` e
  `expirar-pedido.caso-de-uso.spec.ts`; integração com `.integracao.spec.ts`.
- Importe as APIs de `@jest/globals` (tipos da própria versão do Jest).
- Instancie o caso de uso direto, com portas falsas; Nest (`Test.createTestingModule`)
  só para controller e módulo.
- Repositório falso em memória para estado; `jest.fn` tipado para porta simples:

  ```ts
  import { describe, expect, it, jest } from '@jest/globals';

  const liberador: jest.Mocked<LiberadorReserva> = {
    liberar: jest.fn<LiberadorReserva['liberar']>(),
  };
  liberador.liberar.mockResolvedValue(undefined);

  await casoDeUso.executar({ pedidoId });
  expect(liberador.liberar).toHaveBeenCalledTimes(1);
  ```

- Teste o caminho feliz, cada erro de domínio e a **idempotência** (segunda execução
  não muda nada).
- Dinheiro: asserte em `bigint` (`toBe(1500n)`).
- Tempo: injete a porta `Relogio`; `jest.useFakeTimers()` só para temporizador real.
- Mantenha `coverageThreshold` **na raiz** do `jest.config.js`: `global` 80 e 100 nas
  pastas de dinheiro (carteira, reserva, cobrança, estorno). Caminho inexistente
  quebra o Jest: ao criar a pasta, inclua o caminho; ao renomear, atualize.
- `.swcrc` com `legacyDecorator: true` e `decoratorMetadata: true` em `jsc.transform`,
  e `module.type: commonjs`.
- Antes de concluir: `pnpm check` (o `@swc/jest` não checa tipos; o `typecheck` checa).
  Tocou carteira, pedidos, roteamento, pagamentos ou persistência: também
  `pnpm test:integration`.

## Anti-padrões (não faça)

- Matchers removidos no Jest 30 e flag antiga:

  ```ts
  expect(fn).toBeCalled();           // errado: use toHaveBeenCalled()
  expect(fn).toThrowError('x');      // errado: use toThrow('x')
  // CLI: --testPathPattern (errado)  →  --testPathPatterns
  ```

- `any`, `as unknown as` ou `@ts-ignore` para fazer mock compilar; tipe com
  `jest.fn<Porta['metodo']>()`.
- Mockar Prisma em teste unitário (repositório Prisma se testa na integração).
- `"type": "module"` no `package.json` com Jest, ou Node abaixo de 24.9 (o Jest não
  carrega os pacotes ESM do NestJS 12).
- `coverageThreshold` dentro de `projects` (é ignorado).
- Teste que chama provedor, Mercado Pago, Meta ou IA reais.
- Teste que depende da ordem de execução ou de dado deixado por outro teste.

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/jest.md`
- PRD: `../wabazsms-docs/prd.md` (RNF-12, ADR-014)
- Constituição: `.agents/rules/AGENTS.md` (§6 e §7)
- Skills relacionadas: `.agents/skills/tecnologias/testcontainers/`,
  `.agents/skills/arquitetura/`, `.agents/skills/carteira-financeiro/`
