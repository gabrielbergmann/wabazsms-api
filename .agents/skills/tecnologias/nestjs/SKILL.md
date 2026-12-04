---
name: nestjs
description: >-
  Padrões de NestJS 12 na wabazsms-api: módulos por domínio, injeção de portas por token
  Symbol, controladores finos, validação Zod com StandardSchemaValidationPipe e opção
  schema nos decoradores, filtro global de Problem Details, guards, interceptors, SSE com
  @Sse, OpenAPI com @nestjs/swagger para o Orval, ConfigModule validado com Zod e
  encerramento gracioso. Use ao criar ou alterar módulo, controlador, provider, guard,
  interceptor, filtro, pipe, rota SSE, main.ts, configuração ou documentação OpenAPI.
  Não use para regra de negócio do domínio (skill arquitetura) nem para consultas ao
  banco (skill prisma).
---

# NestJS

## Visão geral

O NestJS (12.6.x, projeto CommonJS com Jest, Node 26, TypeScript 6.0.3) monta a camada HTTP
e a injeção de dependência da API sem invadir o domínio. Esta skill evita os erros
recorrentes: regra no controlador, interface injetada sem token, validação que não roda,
erro fora do formato Problem Details e conexão aberta no desligamento.

## Regras (faça)

- **Siga a camada.** Nest só em `apresentacao`, `infraestrutura`, `compartilhado` e
  `<modulo>.modulo.ts`. O `dominio` não importa `@nestjs/*` (o lint barra).

- **Injete portas por token `Symbol`.** O token fica ao lado da interface, em
  `aplicacao/portas/`; o módulo liga o token à implementação da infraestrutura. Importe a
  interface com `import type` (evita o erro TS1272 com `isolatedModules`).

  ```ts
  // aplicacao/portas/pedido.repositorio.ts
  export const PEDIDO_REPOSITORIO = Symbol('PEDIDO_REPOSITORIO');
  export interface PedidoRepositorio {
    buscarPorId(organizacaoId: string, id: string): Promise<Pedido | null>;
  }

  // aplicacao/criar-pedido.caso-de-uso.ts
  @Injectable()
  export class CriarPedidoCasoDeUso {
    constructor(@Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio) {}
    async executar(entrada: CriarPedidoEntrada): Promise<PedidoCriado> { /* ... */ }
  }

  // pedidos.modulo.ts
  @Module({
    controllers: [PedidosControlador],
    providers: [CriarPedidoCasoDeUso, { provide: PEDIDO_REPOSITORIO, useClass: PedidoRepositorioPrisma }],
  })
  export class PedidosModulo {}
  ```

- **Controlador fino:** valida com schema Zod na opção `schema` do decorador, chama **um**
  caso de uso e converte a saída num DTO de resposta. O pipe global
  `StandardSchemaValidationPipe` (de `@nestjs/common`) só valida parâmetros com `schema`.

  ```ts
  @Post()
  @HttpCode(201)
  async criar(
    @Body({ schema: esquemaCriarPedido }) corpo: CriarPedidoCorpo,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<PedidoResposta> {
    return apresentarPedido(await this.criarPedido.executar({ ...corpo, id }));
  }
  ```

- **Registre o pipe global com `exceptionFactory`** que lança o erro de validação do projeto,
  para todo erro sair pelo mesmo filtro. Use `validateCustomDecorators: true` se um
  decorador próprio (`createParamDecorator`) também tiver `schema`.

  ```ts
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({ exceptionFactory: (problemas) => new ErroValidacao(problemas) }),
  );
  ```

- **Um filtro global (`@Catch()`) registrado com `APP_FILTER`** converte erro de domínio,
  erro de validação, `HttpException` e erro desconhecido em Problem Details (RFC 9457,
  `application/problem+json`) com `codigo` estável, mensagem amigável em português e código
  de rastreio; o detalhe técnico vai só para o log. Formato completo na skill `logs-erros`.

- **Guards só decidem acesso** (sessão, perfil da matriz de permissões, chave de API). Guard
  global com `APP_GUARD`; rota pública marcada por metadado lido com `Reflector`.

- **Interceptors para o transversal:** contexto de log (`requestId`, `usuarioId`,
  `organizacaoId`), tempo, cabeçalhos. Registro global com `APP_INTERCEPTOR`.

- **SSE com `@Sse()` devolvendo `Observable<MessageEvent>`**, limpando recursos com
  `finalize`; em handler `async`, use `@SseSignal()` para limpar se o cliente sair antes da
  assinatura.

  ```ts
  @Sse(':id/eventos')
  eventos(@Param('id', { schema: z.uuid() }) id: string, @ContextoRequisicao() ctx: Contexto): Observable<MessageEvent> {
    return this.acompanharPedido.executar(ctx.organizacaoId, id).pipe(
      map((e) => ({ type: e.tipo, id: e.id, data: e.dados })),
      finalize(() => this.liberarAssinatura(id)),
    );
  }
  ```

- **OpenAPI pelo `@nestjs/swagger` 12:** schemas Zod da opção `schema` entram no documento
  sozinhos; respostas com `@ApiResponse({ status: 200, standardSchema: esquema })`. Dê
  `.meta({ id: 'NomeDoContrato' })` aos schemas de contrato. Confira o documento gerado
  depois de mudar contrato, porque o app gera o cliente com Orval a partir dele.

- **Config com `ConfigModule.forRoot({ isGlobal: true, cache: true, validationSchema: esquemaAmbiente })`**
  e leitura tipada com `ConfigService<Ambiente, true>` e `get('CHAVE', { infer: true })`.
  Não leia `process.env` fora do `main.ts` e do `prisma.config.ts`.

- **Encerramento gracioso:** `app.enableShutdownHooks()` no `main.ts`; feche Prisma, Redis e
  workers do BullMQ em `onModuleDestroy`/`onApplicationShutdown`.

- **Teste o módulo trocando portas por falsos** com
  `Test.createTestingModule(...).overrideProvider(TOKEN).useValue(falso)`; nada de provedor
  real (constituição, seção 4).

- **Feche o ciclo:** depois de mexer, rode `pnpm check` e relate o resultado; se tocou
  carteira, pedidos, roteamento, pagamentos ou persistência, rode também
  `pnpm test:integration`.

## Anti-padrões (não faça)

- Regra de negócio no controlador, guard ou interceptor: fica impossível testar sem HTTP e
  duplica regra.

  ```ts
  // errado
  @Post()
  async criar(@Body() corpo: any) {
    if (corpo.valor > saldo) throw new BadRequestException('sem saldo');
    return this.prisma.pedido.create({ data: corpo });
  }
  ```

- `@Body()` sem `schema` (ou `any` no corpo): o pipe deixa passar sem validar.
- Injetar interface sem `@Inject(TOKEN)` ou usar token string: o Nest não resolve, ou
  colide nomes.
- `app.useGlobalFilters(new Filtro())` quando o filtro precisa de injeção: use `APP_FILTER`.
- Lançar `BadRequestException`/`HttpException` de dentro do caso de uso: o caso de uso
  lança erro de domínio; o filtro traduz.
- Misturar `class-validator`/`nestjs-zod` com o pipe de Standard Schema.
- Devolver `bigint` ou entidade do Prisma na resposta: `JSON.stringify` quebra com `bigint`
  e o contrato vaza o banco.
- Depender da ordem de ganchos entre módulos irmãos: no v12 a ordem segue a hierarquia.
- Instalar `typescript@latest` (7.0) ou trocar o projeto para ESM sem decisão: o
  `@nestjs/swagger` e o typescript-eslint não aceitam TS 7, e o Jest da API depende do
  CommonJS.
- Iniciar a aplicação (`pnpm dev`, `pnpm start`) sem pedido.

## Referências

- Guia: `../wabazsms-docs/guias/tecnologias/nestjs.md`
- Guias relacionados: `../wabazsms-docs/guias/tecnologias/zod.md`, `../wabazsms-docs/guias/tecnologias/typescript-eslint-prettier.md`, `../wabazsms-docs/guias/tecnologias/node-pnpm.md`
- PRD do produto: `../wabazsms-docs/prd.md` (ADR-002, ADR-009, ADR-010, ADR-017; RNF-03, RNF-10, RNF-11)
- PRD técnico: `.spec/prd.md` (módulos)
- Skills relacionadas: `.agents/skills/arquitetura/`, `.agents/skills/logs-erros/`, `.agents/skills/seguranca/`, `.agents/skills/convencoes/`, `.agents/skills/tecnologias/prisma/`, `.agents/skills/tecnologias/pino/`, `.agents/skills/tecnologias/jest/`
- Documentação oficial: <https://docs.nestjs.com/migration-guide>, <https://docs.nestjs.com/techniques/validation>, <https://docs.nestjs.com/openapi/introduction>
