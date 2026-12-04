// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import globals from 'globals';

const CAMADAS = ['dominio', 'aplicacao', 'infraestrutura', 'apresentacao'];

/** Camada de um módulo de negócio: src/modulos/<modulo>/<camada>. */
const camadaModulo = (camada) => ({
  type: camada,
  pattern: `src/modulos/*/${camada}`,
  partialMatch: false,
  capture: ['modulo'],
});

/** Camada do compartilhado: src/compartilhado/<camada>. */
const camadaCompartilhada = (camada) => ({
  type: `compartilhado-${camada}`,
  pattern: `src/compartilhado/${camada}`,
  partialMatch: false,
});

const mesmoModulo = { modulo: '{{ from.element.captured.modulo }}' };

export default defineConfig(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'node_modules/**',
      'src/**/gerado/**',
      'jest.config.js',
      'eslint.config.mjs',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        // Tipos usados em construtor injetado precisam de import de valor quando há metadado.
        { fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-console': 'error',
      // As opções do NestJS (NestFactory.create, createApplicationContext) são declaradas como
      // classes, mas a API documentada recebe objeto literal; a regra só gera ruído aqui.
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
    },
  },

  // Fronteiras entre camadas (ADR-002 do produto; ADR-001.19 da spec 001).
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/legacy-templates': false,
      // Sem resolver de .ts as importações relativas ficam "desconhecidas" e passam sem checagem.
      'import/resolver': { node: { extensions: ['.ts', '.js'] } },
      'boundaries/elements': [...CAMADAS.map(camadaModulo), ...CAMADAS.map(camadaCompartilhada)],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            // Domínio do módulo: só o próprio domínio e o domínio compartilhado.
            {
              from: { element: { type: 'dominio' } },
              allow: [
                { to: { element: { type: 'dominio', captured: mesmoModulo } } },
                { to: { element: { type: 'compartilhado-dominio' } } },
              ],
            },
            // Aplicação do módulo: domínio e aplicação próprios; domínio e aplicação compartilhados.
            {
              from: { element: { type: 'aplicacao' } },
              allow: [
                { to: { element: { types: ['dominio', 'aplicacao'], captured: mesmoModulo } } },
                {
                  to: { element: { types: ['compartilhado-dominio', 'compartilhado-aplicacao'] } },
                },
              ],
            },
            // Infraestrutura: tudo do próprio módulo e do compartilhado; aplicação de outros
            // módulos (contrato público: casos de uso exportados pelo módulo dono).
            {
              from: { element: { type: 'infraestrutura' } },
              allow: [
                { to: { element: { types: CAMADAS, captured: mesmoModulo } } },
                { to: { element: { type: 'aplicacao' } } },
                {
                  to: {
                    element: {
                      types: CAMADAS.map((camada) => `compartilhado-${camada}`),
                    },
                  },
                },
              ],
            },
            // Apresentação: tudo do próprio módulo e do compartilhado.
            {
              from: { element: { type: 'apresentacao' } },
              allow: [
                { to: { element: { types: CAMADAS, captured: mesmoModulo } } },
                {
                  to: {
                    element: {
                      types: CAMADAS.map((camada) => `compartilhado-${camada}`),
                    },
                  },
                },
              ],
            },
            // Compartilhado segue a mesma direção entre as próprias camadas.
            {
              from: { element: { type: 'compartilhado-dominio' } },
              allow: { to: { element: { type: 'compartilhado-dominio' } } },
            },
            {
              from: { element: { type: 'compartilhado-aplicacao' } },
              allow: {
                to: { element: { types: ['compartilhado-dominio', 'compartilhado-aplicacao'] } },
              },
            },
            {
              from: {
                element: { types: ['compartilhado-infraestrutura', 'compartilhado-apresentacao'] },
              },
              allow: {
                to: {
                  element: { types: CAMADAS.map((camada) => `compartilhado-${camada}`) },
                },
              },
            },
          ],
        },
      ],
    },
  },

  // Aplicação (módulos e compartilhado) não conhece ORM nem validação de borda.
  {
    files: ['src/modulos/*/aplicacao/**/*.ts', 'src/compartilhado/aplicacao/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@prisma/*', '**/gerado/**'],
              message: 'Prisma só na infraestrutura (ADR-003).',
            },
            {
              group: ['zod'],
              message: 'Zod só nas bordas (apresentacao, infraestrutura, config).',
            },
            {
              group: ['ioredis', 'bullmq', '@nestjs/bullmq'],
              message: 'Redis e filas só na infraestrutura.',
            },
          ],
        },
      ],
    },
  },
  // Domínio (módulos e compartilhado) não importa nada de fora dele.
  {
    files: ['src/modulos/*/dominio/**/*.ts', 'src/compartilhado/dominio/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@nestjs/*',
                '@prisma/*',
                '**/gerado/**',
                'zod',
                'bullmq',
                'ioredis',
                'rxjs',
                'node:*',
              ],
              message: 'O domínio não importa nada de fora dele (constituição, seção 8).',
            },
          ],
        },
      ],
    },
  },
  // Testes: regras de tipo estrito continuam; permitem funções sem tipo de retorno explícito.
  {
    files: ['**/*.spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },

  eslintConfigPrettier,
);
