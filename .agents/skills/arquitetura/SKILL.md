---
name: arquitetura
description: >-
  Clean Architecture por módulo do wabazsms-api: camadas dominio, aplicacao,
  infraestrutura e apresentacao, direção de dependência, portas e adaptadores, casos
  de uso com o método executar, eventos entre módulos e onde cada arquivo vai. Use ao
  criar ou mover módulo, entidade, objeto de valor, caso de uso, porta, repositório,
  adaptador, controlador, processador de fila ou ao decidir em que camada fica uma
  regra. Não use para nomes de arquivo e commits (skill convencoes) nem para schema
  Prisma (skill database).
---

# Arquitetura

## Visão geral

A API é dividida em módulos de negócio, cada um com quatro camadas (ADR-002). O
objetivo é trocar provedor, banco ou framework sem tocar no domínio e testar as regras
de dinheiro sem infraestrutura. Toda decisão de "onde fica isto" se resolve por esta
skill; se um caso não couber nela, pergunte antes de inventar uma camada nova.

## Mapa de pastas

```text
src/
  compartilhado/
    dominio/          Dinheiro, ErroDominio, tipos base de entidade e evento
    aplicacao/        portas transversais (GerenciadorTransacao, PublicadorEventos, GeradorId)
    infraestrutura/   config (Zod), logger (Pino), PrismaServico, Redis, criptografia,
                      idempotencia
    apresentacao/     filtro global de erros, guards, decorators, pipe de validacao Zod
  modulos/
    pedidos/
      dominio/
        pedido.entidade.ts
        numero-telefone.valor.ts
        pedido.erros.ts
        codigo-recebido.evento.ts
      aplicacao/
        casos-de-uso/criar-pedido.caso-de-uso.ts      (+ .spec.ts ao lado)
        portas/pedido.repositorio.ts                  interface PedidoRepositorio
      infraestrutura/
        pedido.repositorio.prisma.ts                  PedidoRepositorioPrisma
        filas/expirar-pedido.processador.ts
      apresentacao/
        pedidos.controlador.ts
        criar-pedido.esquema.ts
      pedidos.modulo.ts
```

Módulos e requisitos (PRD técnico, `.spec/prd.md`): `identidade` (RF-AUT),
`organizacoes` (RF-ORG), `carteira` (RF-CAR), `pagamentos` (RF-CAR-02 a 05), `pedidos`
(RF-PED), `provedores` (RF-ROT), `meta` (RF-META), `landings` (RF-LP), `integracoes`
(RF-API), `administracao` (RF-ADM), `notificacoes` (RF-NOT), `auditoria` (RF-AUD-01).

## Regras (faça)

- **Respeite a direção de dependência:** `apresentacao → aplicacao → dominio`;
  `infraestrutura` implementa portas declaradas em `aplicacao`. O domínio não importa
  NestJS, Prisma, Zod, BullMQ nem nada fora de `dominio/` e `compartilhado/dominio/`.
  Motivo: o domínio é o que tem 100% de cobertura e precisa rodar sem framework.

  ```typescript
  // modulos/pedidos/dominio/pedido.entidade.ts
  import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
  import { PedidoErros } from './pedido.erros';

  export class Pedido {
    private constructor(private props: PedidoProps) {}

    registrarCodigo(codigoRecebido: string, agora: Date): void {
      if (this.props.status !== 'AGUARDANDO_CODIGO') {
        throw PedidoErros.statusInvalido(this.props.status);
      }
      this.props.status = 'CODIGO_RECEBIDO';
      this.props.codigoRecebido = codigoRecebido;
      this.props.codigoRecebidoEm = agora;
    }
  }
  ```

- **Um caso de uso por classe, com um único método público `executar`.** Ele orquestra:
  carrega pelas portas, chama o domínio, persiste e publica eventos. Regra de negócio
  fica na entidade ou no objeto de valor, não no caso de uso.

  ```typescript
  // modulos/pedidos/aplicacao/casos-de-uso/criar-pedido.caso-de-uso.ts
  @Injectable()
  export class CriarPedidoCasoDeUso {
    constructor(
      @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
      @Inject(CARTEIRA_PORTA) private readonly carteira: CarteiraPorta,
      @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    ) {}

    async executar(entrada: CriarPedidoEntrada): Promise<PedidoCriadoSaida> {
      return this.transacao.emTransacao(async () => {
        const pedido = Pedido.criar({ /* ... */ });
        await this.carteira.reservar({ organizacaoId: entrada.organizacaoId, pedidoId: pedido.id, valor: pedido.preco });
        await this.pedidos.salvar(pedido);
        return { pedidoId: pedido.id };
      });
    }
  }
  ```

  O `@Injectable` e o `@Inject` do NestJS são aceitos na camada de aplicação; a
  aplicação depende só de interfaces e tokens, nunca de classe de infraestrutura.

- **Declare portas como interface na aplicação e injete por token `Symbol`.** A
  implementação concreta fica em `infraestrutura/` e é ligada no `*.modulo.ts`.

  ```typescript
  // aplicacao/portas/pedido.repositorio.ts
  export const PEDIDO_REPOSITORIO = Symbol('PEDIDO_REPOSITORIO');
  export interface PedidoRepositorio {
    buscarPorId(organizacaoId: string, id: string): Promise<Pedido | null>;
    contarEmAndamento(organizacaoId: string): Promise<number>;
    salvar(pedido: Pedido): Promise<void>;
  }

  // pedidos.modulo.ts
  @Module({
    providers: [
      CriarPedidoCasoDeUso,
      { provide: PEDIDO_REPOSITORIO, useClass: PedidoRepositorioPrisma },
    ],
  })
  export class PedidosModulo {}
  ```

- **Repositório devolve entidade de domínio, não modelo Prisma.** O mapeamento
  linha ↔ entidade fica dentro do `*.repositorio.prisma.ts`. Motivo: tipos do Prisma
  vazando para a aplicação acoplam a regra ao ORM.

- **Integração externa é sempre porta + adaptador.** Provedores de número
  (`ProvedorNumerosPorta`), Mercado Pago, Meta, SES, MinIO, Turnstile e Google ficam
  atrás de uma porta da aplicação, com adaptador em `infraestrutura/adaptadores/`. Nos
  testes, a porta recebe um adaptador falso. Ver skill `provedores-roteamento`.

- **Controlador é fino:** valida a entrada com o esquema Zod, monta o contexto
  (organização e usuário vêm da sessão ou da chave de API, nunca do corpo) e chama o
  caso de uso. Nada de regra, Prisma ou chamada externa no controlador.

  ```typescript
  @Post()
  @Perfis('ADMIN', 'OPERADOR')
  async criar(
    @Contexto() contexto: ContextoRequisicao,
    @Body(new ValidacaoZodPipe(criarPedidoEsquema)) corpo: CriarPedidoCorpo,
  ) {
    return this.criarPedido.executar({ ...corpo, organizacaoId: contexto.organizacaoId, usuarioId: contexto.usuarioId });
  }
  ```

- **Processador de fila também é fino:** valida o dado do job e chama um caso de uso.
  Ver skill `filas-tarefas`.

- **Comunicação entre módulos passa por contrato público.** Um módulo usa outro por uma
  porta própria (ex.: `CarteiraPorta` em `pedidos/aplicacao/portas/`) implementada com
  casos de uso exportados pelo módulo dono, ou reage a um evento de domínio. Nunca
  importe repositório, entidade interna ou tabela de outro módulo.

- **Eventos de domínio para efeitos colaterais entre módulos.** A entidade registra o
  fato (`CodigoRecebidoEvento`); o caso de uso publica pela porta `PublicadorEventos`
  **depois do commit**. Efeito que não pode se perder (webhook de saída, e-mail,
  notificação) vira job no BullMQ, que sobrevive a reinício. O mecanismo concreto de
  publicação é definido na spec de fundação; se ainda não existir, pergunte.

  ```typescript
  // dominio/codigo-recebido.evento.ts
  export class CodigoRecebidoEvento {
    constructor(
      readonly pedidoId: string,
      readonly organizacaoId: string,
      readonly ocorridoEm: Date,
    ) {}
  }
  ```

- **Transação que envolve mais de um repositório usa a porta `GerenciadorTransacao`**
  de `compartilhado/aplicacao`, e os repositórios Prisma usam o cliente da transação
  corrente. Assim a reserva na carteira e a criação do pedido são atômicas (RNF-13).

- **Ids e datas entram pela aplicação.** O id (UUID v7, ADR-015) vem da porta
  `GeradorId` e o "agora" de uma porta de relógio, para que o domínio seja
  determinístico nos testes.

## Anti-padrões (não faça)

- Regra de negócio no controlador ou no repositório.

  ```typescript
  // errado: regra de saldo e acesso ao Prisma no controlador
  @Post()
  async criar(@Body() corpo: any) {
    const saldo = await this.prisma.lancamento.aggregate({ /* ... */ });
    if (saldo < corpo.valor) throw new BadRequestException('sem saldo');
  }
  ```

- Domínio importando framework ou ORM.

  ```typescript
  // errado: dominio/pedido.entidade.ts
  import { Injectable } from '@nestjs/common';
  import { Pedido as PedidoPrisma } from '@prisma/client';
  ```

- Um módulo consultando a tabela de outro (`pedidos` lendo `lancamentos` direto): quebra
  o isolamento e espalha a regra do saldo.
- Caso de uso "faz tudo" (`PedidoServico` com dez métodos). Um caso de uso por classe.
- Publicar evento antes do commit: o consumidor reage a um dado que pode sofrer
  rollback.
- Criar camada, pasta ou padrão novo (ex.: `services/`, `helpers/`, `utils/` soltos)
  sem perguntar.

## Referências

- PRD do produto: `../wabazsms-docs/prd.md` — ADR-002, ADR-003, ADR-005, ADR-009,
  ADR-015, RNF-13.
- PRD técnico: `.spec/prd.md` — tabela de módulos e entidades.
- Constituição: `.agents/rules/AGENTS.md` (seções 3, 7 e 8).
- Guias: `../wabazsms-docs/guias/tecnologias/nestjs.md`,
  `../wabazsms-docs/guias/tecnologias/typescript-eslint-prettier.md` (regra de lint de
  camadas).
- Skills relacionadas: `convencoes`, `database`, `filas-tarefas`, `logs-erros`,
  `tecnologias/nestjs`.
