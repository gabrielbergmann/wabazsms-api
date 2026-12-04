import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../compartilhado/dominio/erro-dominio';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { AjustarSaldoCasoDeUso } from './aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { CapturarReservaCasoDeUso } from './aplicacao/casos-de-uso/capturar-reserva.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from './aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { CreditarCasoDeUso } from './aplicacao/casos-de-uso/creditar.caso-de-uso';
import { ExportarExtratoCsvCasoDeUso } from './aplicacao/casos-de-uso/exportar-extrato-csv.caso-de-uso';
import { ListarLancamentosCasoDeUso } from './aplicacao/casos-de-uso/listar-lancamentos.caso-de-uso';
import { ReservarSaldoCasoDeUso } from './aplicacao/casos-de-uso/reservar-saldo.caso-de-uso';

const SISTEMA = { tipo: 'SISTEMA' as const, id: null };
const R = (centavos: number): Dinheiro => Dinheiro.deCentavos(BigInt(centavos));

/**
 * Carteira contra PostgreSQL real (spec 004): bloqueio da carteira sob concorrência (RNF02),
 * CHECKs, gatilho de imutabilidade, filtros do extrato e CSV em lotes. Escrito sem Docker
 * disponível: roda com `pnpm test:integration`.
 */
describe('carteira (integração com PostgreSQL)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let organizacaoId: string;

  const caso = <T>(tipo: new (...args: never[]) => T): T => app.get(tipo);

  beforeAll(async () => {
    app = await criarAplicacao();
    prisma = app.get(PrismaServico);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    const agora = new Date();
    const usuarioId = randomUUID();
    organizacaoId = randomUUID();
    await prisma.usuario.create({
      data: {
        id: usuarioId,
        nome: 'Ana',
        email: `ana-${usuarioId}@exemplo.com.br`,
        status: 'ATIVO',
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
  });

  async function creditar(centavos: number): Promise<void> {
    await caso(CreditarCasoDeUso).executar({
      organizacaoId,
      referencia: { tipo: 'RECARGA', id: randomUUID() },
      autor: SISTEMA,
      valor: R(centavos),
      descricao: 'Recarga Pix',
    });
  }

  it('RNF02: 50 reservas simultâneas sobre saldo para 20 nunca deixam o saldo negativo', async () => {
    await creditar(2000);
    const resultados = await Promise.allSettled(
      Array.from({ length: 50 }, () =>
        caso(ReservarSaldoCasoDeUso).executar({
          organizacaoId,
          referencia: { tipo: 'PEDIDO', id: randomUUID() },
          autor: SISTEMA,
          valor: R(100),
          descricao: 'Reserva do pedido',
        }),
      ),
    );
    const ok = resultados.filter((resultado) => resultado.status === 'fulfilled');
    const recusadas = resultados.filter((resultado) => resultado.status === 'rejected');
    expect(ok).toHaveLength(20);
    for (const recusada of recusadas) {
      expect(recusada.reason).toBeInstanceOf(ErroDominio);
    }
    const saldo = await caso(ConsultarSaldoCasoDeUso).executar({ organizacaoId });
    expect(saldo.saldoDisponivel.centavos).toBe(0n);
    expect(saldo.saldoReservado.centavos).toBe(2000n);
    const sequencias = await prisma.lancamento.findMany({
      where: { organizacaoId },
      orderBy: { sequencia: 'asc' },
      select: { sequencia: true },
    });
    expect(sequencias.map((linha) => Number(linha.sequencia))).toEqual(
      Array.from({ length: 21 }, (_, indice) => indice + 1),
    );
  });

  it('mesma referência em paralelo grava uma vez só (unicidade por tipo e referência)', async () => {
    await creditar(1000);
    const referencia = { tipo: 'PEDIDO' as const, id: randomUUID() };
    await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        caso(ReservarSaldoCasoDeUso).executar({
          organizacaoId,
          referencia,
          autor: SISTEMA,
          valor: R(300),
          descricao: 'Reserva do pedido',
        }),
      ),
    );
    expect(
      await prisma.lancamento.count({ where: { referenciaId: referencia.id, tipo: 'RESERVA' } }),
    ).toBe(1);
    await caso(CapturarReservaCasoDeUso).executar({ organizacaoId, referencia, autor: SISTEMA });
    const saldo = await caso(ConsultarSaldoCasoDeUso).executar({ organizacaoId });
    expect(saldo.saldoDisponivel.centavos).toBe(700n);
    expect(saldo.saldoReservado.centavos).toBe(0n);
  });

  it('livro-caixa imutável: o gatilho recusa UPDATE e DELETE', async () => {
    await creditar(1000);
    await expect(
      prisma.$executeRaw`UPDATE lancamentos SET descricao = 'alterado'`,
    ).rejects.toThrow();
    await expect(prisma.$executeRaw`DELETE FROM lancamentos`).rejects.toThrow();
    expect(await prisma.lancamento.count()).toBe(1);
  });

  it('CHECKs recusam saldo negativo e valor zero direto no banco', async () => {
    await creditar(1000);
    const carteira = await prisma.carteira.findUniqueOrThrow({ where: { organizacaoId } });
    const base = {
      carteiraId: carteira.id,
      organizacaoId,
      tipo: 'AJUSTE' as const,
      referenciaTipo: 'AJUSTE',
      descricao: 'teste',
      autorTipo: 'SISTEMA' as const,
      criadoEm: new Date(),
      efeitoReservadoCentavos: 0n,
      saldoReservadoAposCentavos: 0n,
    };
    await expect(
      prisma.lancamento.create({
        data: {
          ...base,
          id: randomUUID(),
          referenciaId: randomUUID(),
          sequencia: 2n,
          valorCentavos: 2000n,
          efeitoDisponivelCentavos: -2000n,
          saldoDisponivelAposCentavos: -1000n,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.lancamento.create({
        data: {
          ...base,
          id: randomUUID(),
          referenciaId: randomUUID(),
          sequencia: 2n,
          valorCentavos: 0n,
          efeitoDisponivelCentavos: 0n,
          saldoDisponivelAposCentavos: 1000n,
        },
      }),
    ).rejects.toThrow();
  });

  it('extrato filtra por tipo e período e o CSV percorre tudo em lotes', async () => {
    await creditar(5000);
    await caso(AjustarSaldoCasoDeUso).executar({
      organizacaoId,
      valor: R(-1000),
      motivo: 'Correção de teste',
      autor: SISTEMA,
    });
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
      new Date(),
    );
    const listar = caso(ListarLancamentosCasoDeUso);
    const ajustes = await listar.executar({
      organizacaoId,
      tipos: ['AJUSTE'],
      de: hoje,
      ate: hoje,
      pagina: 1,
      tamanho: 20,
    });
    expect(ajustes.total).toBe(1);
    expect(ajustes.itens[0]?.paraProps().efeitoDisponivel.centavos).toBe(-1000n);
    const ontem = await listar.executar({
      organizacaoId,
      ate: '2020-01-01',
      pagina: 1,
      tamanho: 20,
    });
    expect(ontem.total).toBe(0);

    const extrato = await caso(ExportarExtratoCsvCasoDeUso).executar({ organizacaoId });
    let texto = '';
    for await (const linha of extrato.linhas) texto += linha;
    expect(texto.split('\r\n').filter((linha) => linha !== '')).toHaveLength(3);
    expect(texto).toContain('Correção de teste');
  });
});
