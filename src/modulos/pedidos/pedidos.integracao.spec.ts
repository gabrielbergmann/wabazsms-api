import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NumerosFalsos } from '../../../test/falsos/pedidos';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import { type ErroDominio } from '../../compartilhado/dominio/erro-dominio';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { AjustarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { CancelarPedidoCasoDeUso } from './aplicacao/casos-de-uso/cancelar-pedido.caso-de-uso';
import { CriarPedidoCasoDeUso } from './aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from './aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import { ExpirarPedidoCasoDeUso } from './aplicacao/casos-de-uso/expirar-pedido.caso-de-uso';
import { LimparCodigosPedidosCasoDeUso } from './aplicacao/casos-de-uso/limpar-codigos-pedidos.caso-de-uso';
import { ListarPedidosCasoDeUso } from './aplicacao/casos-de-uso/listar-pedidos.caso-de-uso';
import { RegistrarCodigoPedidoCasoDeUso } from './aplicacao/casos-de-uso/registrar-codigo-pedido.caso-de-uso';
import { NUMEROS_PORTA } from './aplicacao/portas/numeros.porta';
import type { NivelPedido } from './dominio/nivel';
import {
  AgendadorRotinasPedidos,
  CicloPedidosProcessador,
  ManutencaoPedidosProcessador,
} from './infraestrutura/filas/pedidos.processadores';

/**
 * Pedidos ponta a ponta contra PostgreSQL e Redis reais (spec 006): reserva, captura e
 * liberação no livro-caixa da carteira, linha do tempo, limite de pedidos em andamento com
 * criações simultâneas (RNF03) e retenção do código. Os provedores (005) são FALSOS em memória:
 * nunca chama fornecedor. Escrito sem Docker disponível: roda com `pnpm test:integration`.
 */
describe('pedidos (integração com PostgreSQL e Redis)', () => {
  // O fornecedor falso devolve números com o tempo mínimo de cancelamento já passado.
  const numeros = new NumerosFalsos({ agora: () => new Date(Date.now() - 300_000) });
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let organizacaoId: string;
  let usuarioId: string;

  beforeAll(async () => {
    app = await criarAplicacao(
      [],
      [
        { provide: NUMEROS_PORTA, useValue: numeros },
        // A varredura e a limpeza são chamadas pelo teste, não pelo Job Scheduler.
        { provide: AgendadorRotinasPedidos, useValue: {} },
      ],
    );
    await pararWorker(app.get(CicloPedidosProcessador));
    await pararWorker(app.get(ManutencaoPedidosProcessador));
    prisma = app.get(PrismaServico);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    numeros.tentativas.clear();
    numeros.proximos = [];
    const agora = new Date();
    usuarioId = randomUUID();
    organizacaoId = randomUUID();
    await prisma.usuario.create({
      data: {
        id: usuarioId,
        nome: 'Maria Souza',
        email: `maria-${usuarioId}@exemplo.com.br`,
        status: 'ATIVO',
        emailConfirmadoEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.organizacao.create({
      data: {
        id: organizacaoId,
        nome: 'Loja Exemplo',
        documentoTipo: 'CNPJ',
        documentoNumero: '11444777000161',
        emailContato: 'contato@exemplo.com.br',
        status: 'ATIVA',
        criadaPorUsuarioId: usuarioId,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    // Membro ativo: a notificação do app só vai para membros (spec 003).
    await prisma.membro.create({
      data: {
        id: randomUUID(),
        organizacaoId,
        usuarioId,
        perfil: 'ADMIN',
        status: 'ATIVO',
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await app.get(AjustarSaldoCasoDeUso).executar({
      organizacaoId,
      valor: Dinheiro.deCentavos(100_000n),
      motivo: 'Saldo de teste',
      autor: { tipo: 'SISTEMA', id: null },
      ajusteId: randomUUID(),
    });
    const definir = app.get(DefinirPrecoNivelCasoDeUso);
    for (const [nivel, preco] of [
      ['BRONZE', 900],
      ['SILVER', 1300],
      ['GOLD', 1900],
    ] as const) {
      await definir.executar({ nivel, precoCentavos: preco, usuarioId });
    }
  });

  function criar(nivel: NivelPedido = 'SILVER') {
    return app.get(CriarPedidoCasoDeUso).executar({
      organizacaoId,
      usuarioId,
      chaveApiId: null,
      nivel,
      aceiteVendaConcluida: true,
      ativacaoWaba: null,
    });
  }

  async function saldo() {
    return app.get(ConsultarSaldoCasoDeUso).executar({ organizacaoId });
  }

  it('cria, recebe o código e cobra uma vez só, sem gravar o código na linha do tempo', async () => {
    const detalhe = await criar();
    expect(detalhe.dados.status).toBe('AGUARDANDO_CODIGO');
    expect((await saldo()).saldoReservado.centavos).toBe(1300n);
    expect(await prisma.eventoPedido.count({ where: { pedidoId: detalhe.dados.id } })).toBe(3);

    const tentativaId = detalhe.dados.tentativaAtualId ?? '';
    numeros.entregarCodigo(tentativaId, '482913');
    const registrar = app.get(RegistrarCodigoPedidoCasoDeUso);
    expect(await registrar.executar({ pedidoId: detalhe.dados.id, tentativaId })).toBe('PRIMEIRO');
    expect(await registrar.executar({ pedidoId: detalhe.dados.id, tentativaId })).toBe('IGNORADO');

    const depois = await saldo();
    expect(depois.saldoDisponivel.centavos).toBe(100_000n - 1300n);
    expect(depois.saldoReservado.centavos).toBe(0n);
    const linha = await prisma.pedido.findUniqueOrThrow({ where: { id: detalhe.dados.id } });
    expect(linha).toMatchObject({ status: 'CODIGO_RECEBIDO', codigoRecebido: '482913' });
    const eventos = await prisma.eventoPedido.findMany({ where: { pedidoId: detalhe.dados.id } });
    const auditoria = await prisma.auditoria.findMany({ where: { recursoId: detalhe.dados.id } });
    expect(JSON.stringify(eventos)).not.toContain('482913');
    expect(JSON.stringify(auditoria)).not.toContain('482913');
    expect(
      await prisma.notificacao.count({ where: { tipo: 'pedido.codigo_recebido', usuarioId } }),
    ).toBe(1);
  });

  it('cancelamento e expiração devolvem o valor reservado', async () => {
    const cancelado = await criar();
    await app.get(CancelarPedidoCasoDeUso).executar({
      organizacaoId,
      pedidoId: cancelado.dados.id,
      usuarioId,
      chaveApiId: null,
    });
    const expirado = await criar('GOLD');
    expect(await app.get(ExpirarPedidoCasoDeUso).executar({ pedidoId: expirado.dados.id })).toBe(
      'EXPIRADO',
    );
    numeros.proximos = [null];
    const semNumero = await criar('BRONZE');
    expect(semNumero.dados.motivoCancelamento).toBe('SEM_NUMERO_DISPONIVEL');

    const atual = await saldo();
    expect(atual.saldoDisponivel.centavos).toBe(100_000n);
    expect(atual.saldoReservado.centavos).toBe(0n);
    const status = await prisma.pedido.findMany({
      where: { organizacaoId },
      orderBy: { criadoEm: 'asc' },
      select: { status: true },
    });
    expect(status.map((linha) => linha.status)).toEqual(['CANCELADO', 'EXPIRADO', 'CANCELADO']);
    expect(await prisma.notificacao.count({ where: { tipo: 'pedido.expirado' } })).toBe(1);
  });

  it('RNF03: 40 criações simultâneas com 25 em andamento: 5 sucessos e 35 recusas', async () => {
    for (let i = 0; i < 25; i += 1) await criar('BRONZE');
    const resultados = await Promise.allSettled(Array.from({ length: 40 }, () => criar('BRONZE')));
    const sucessos = resultados.filter((resultado) => resultado.status === 'fulfilled');
    const recusas = resultados.flatMap((resultado) =>
      resultado.status === 'rejected' ? [resultado.reason as ErroDominio] : [],
    );
    expect(sucessos).toHaveLength(5);
    expect(recusas.map((recusa) => recusa.codigo)).toEqual(
      Array.from({ length: 35 }, () => 'PEDIDO_LIMITE_EM_ANDAMENTO'),
    );
    expect(await prisma.pedido.count({ where: { organizacaoId } })).toBe(30);
    expect((await saldo()).saldoReservado.centavos).toBe(30n * 900n);
  });

  it('lista só os pedidos da organização, com filtros e período', async () => {
    await criar('SILVER');
    await criar('GOLD');
    const listar = app.get(ListarPedidosCasoDeUso);
    const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const pagina = await listar.executar({
      organizacaoId,
      pagina: 1,
      tamanho: 20,
      nivel: 'GOLD',
      status: ['AGUARDANDO_CODIGO'],
      de: hoje,
      ate: hoje,
    });
    expect(pagina.total).toBe(1);
    expect(pagina.itens[0]?.criadoPor.nome).toBe('Maria Souza');
    const outra = await listar.executar({ organizacaoId: randomUUID(), pagina: 1, tamanho: 20 });
    expect(outra.total).toBe(0);
  });

  it('RF30: apaga o código recebido há mais de 30 dias', async () => {
    const detalhe = await criar();
    const tentativaId = detalhe.dados.tentativaAtualId ?? '';
    numeros.entregarCodigo(tentativaId, '111111');
    await app
      .get(RegistrarCodigoPedidoCasoDeUso)
      .executar({ pedidoId: detalhe.dados.id, tentativaId });
    await prisma.pedido.update({
      where: { id: detalhe.dados.id },
      data: { codigoRecebidoEm: new Date(Date.now() - 31 * 86_400_000) },
    });
    expect(await app.get(LimparCodigosPedidosCasoDeUso).executar()).toEqual({ apagados: 1 });
    const linha = await prisma.pedido.findUniqueOrThrow({ where: { id: detalhe.dados.id } });
    expect(linha.codigoRecebido).toBeNull();
    expect(linha.codigoApagadoEm).not.toBeNull();
  });

  it('CHECK do preço recusa valor fora da faixa direto no banco', async () => {
    await expect(
      prisma.precoNivel.update({ where: { nivel: 'GOLD' }, data: { precoCentavos: 50n } }),
    ).rejects.toThrow();
  });
});
