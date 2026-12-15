// @ts-check
/** @type {import('jest').Config} */
const base = {
  transform: { '^.+\\.(t|j)s$': '@swc/jest' },
  testEnvironment: 'node',
  moduleFileExtensions: ['ts', 'js', 'json'],
  // Imports relativos com extensão .js (padrão nodenext do cliente gerado do Prisma).
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  clearMocks: true,
  restoreMocks: true,
  setupFiles: ['<rootDir>/test/preparar-teste.ts'],
};

/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      ...base,
      displayName: 'unitario',
      testMatch: ['<rootDir>/src/**/*.spec.ts'],
      testPathIgnorePatterns: ['/node_modules/', '\\.integracao\\.spec\\.ts$'],
    },
    {
      ...base,
      displayName: 'integracao',
      testMatch: ['<rootDir>/src/**/*.integracao.spec.ts'],
      setupFiles: [...base.setupFiles, '<rootDir>/test/integracao/carregar-ambiente.ts'],
      globalSetup: '<rootDir>/test/integracao/preparar-ambiente.ts',
      globalTeardown: '<rootDir>/test/integracao/encerrar-ambiente.ts',
      testTimeout: 60000,
    },
  ],
  // Opções abaixo só valem na raiz (dentro de "projects" são ignoradas).
  coverageProvider: 'v8',
  collectCoverageFrom: [
    '<rootDir>/src/**/*.ts',
    '!<rootDir>/src/**/*.spec.ts',
    '!<rootDir>/src/**/*.modulo.ts',
    '!<rootDir>/src/main.ts',
    '!<rootDir>/src/app.modulo.ts',
    '!<rootDir>/src/scripts/**',
    '!<rootDir>/src/**/gerado/**',
    // Adaptadores que só fazem sentido contra PostgreSQL/Redis/S3 reais: cobertos pelo projeto
    // `integracao` (pnpm test:integration), fora da cobertura do pnpm test (ADR-001.23).
    '!<rootDir>/src/**/*.prisma.ts',
    '!<rootDir>/src/**/*.redis.ts',
    '!<rootDir>/src/**/*.semeador.ts',
    '!<rootDir>/src/compartilhado/infraestrutura/prisma/prisma.servico.ts',
  ],
  coverageThreshold: {
    global: { branches: 80, functions: 80, lines: 80, statements: 80 },
    // Regras de dinheiro: 100% (RNF-12); a carteira e a recarga estão no fim (spec 004).
    './src/compartilhado/dominio/{dinheiro*,documento.valor}.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 002: política de senha e TOTP com 100% (o documento foi para o compartilhado na 003).
    './src/modulos/identidade/dominio/{senha.valor,totp,base32}.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 003 (RNF07): catálogo de permissões e regra do último Admin com 100%.
    './src/modulos/organizacoes/dominio/{catalogo-permissoes,politica-ultimo-admin}.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 005 (RNF06): estratégias de roteamento com 100%.
    './src/modulos/provedores/dominio/estrategias.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 004 (RNF-12): domínio de dinheiro com 100% (carteira, recarga e conciliação).
    './src/modulos/carteira/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/carteira/aplicacao/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/pagamentos/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/pagamentos/aplicacao/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 006 (RNF07): domínio e casos de uso de pedidos com 100% (reserva, captura e
    // liberação, prazos e máquina de estados).
    './src/modulos/pedidos/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/pedidos/aplicacao/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 007 (plano, passo 3): domínio da Meta com 100% (máquina de estados da ativação e
    // tradução dos erros da Graph API).
    './src/modulos/meta/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 008 (RNF06): domínio das landings e escape único do renderizador com 100%.
    './src/modulos/landings/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/landings/infraestrutura/renderizacao/escape.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 009 (RNF07): ChaveApi (formato e verificação) e todo o domínio de integrações,
    // assinador dos webhooks e validador de destino (SSRF) com 100%.
    './src/modulos/integracoes/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/integracoes/infraestrutura/seguranca/{assinador-webhook.hmac,validador-destino.blocklist}.ts':
      {
        branches: 100,
        functions: 100,
        lines: 100,
        statements: 100,
      },
    './src/compartilhado/dominio/{limites-recarga,duracao-iso,fuso-sao-paulo}.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 012 (RNF06): toda decisão de aceitar ou recusar token e código da extensão com 100%.
    './src/modulos/extensao/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/extensao/aplicacao/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/extensao/infraestrutura/adaptadores/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/identidade/aplicacao/casos-de-uso/{validar-sessao,abrir-sessao-extensao}.caso-de-uso.ts':
      {
        branches: 100,
        functions: 100,
        lines: 100,
        statements: 100,
      },
    './src/modulos/identidade/apresentacao/sessao.guarda.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Spec 010 (RNF05): domínio e casos de uso da administração com 100% (ajuste e estorno
    // manuais, teto, motivo, períodos e indicadores do painel).
    './src/modulos/administracao/dominio/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './src/modulos/administracao/aplicacao/': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
};
