import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { limparBanco } from '../../../../test/integracao/limpar-banco';
import type { NovaChaveIdempotencia } from '../../aplicacao/idempotencia/chave-idempotencia.repositorio';
import { GeradorIdUuidV7 } from '../identificadores/gerador-id-uuid-v7';
import type { Ambiente } from '../config/ambiente.esquema';
import { PrismaServico } from '../prisma/prisma.servico';
import { ChaveIdempotenciaRepositorioPrisma } from './chave-idempotencia.repositorio.prisma';

const ORGANIZACAO = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61';
const geradorId = new GeradorIdUuidV7();
const agora = new Date('2026-12-03T10:00:00.000Z');
const minutos = (quantidade: number) => new Date(agora.getTime() + quantidade * 60_000);

function nova(
  chave: string,
  sobrescrever: Partial<NovaChaveIdempotencia> = {},
): NovaChaveIdempotencia {
  return {
    id: geradorId.gerar(),
    organizacaoId: ORGANIZACAO,
    chave,
    metodo: 'POST',
    rota: '/v1/recargas',
    hashRequisicao: 'hash-a',
    criadoEm: agora,
    travadaAte: minutos(1),
    expiraEm: minutos(24 * 60),
    ...sobrescrever,
  };
}

describe('ChaveIdempotenciaRepositorioPrisma (integracao)', () => {
  let prisma: PrismaServico;
  let repositorio: ChaveIdempotenciaRepositorioPrisma;

  beforeAll(() => {
    const config = new ConfigService<Ambiente, true>({ BANCO_URL: process.env['BANCO_URL'] });
    prisma = new PrismaServico(config);
    repositorio = new ChaveIdempotenciaRepositorioPrisma(prisma);
  });

  beforeEach(async () => {
    await limparBanco(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('reserva uma unica vez sob concorrencia', async () => {
    const chave = geradorId.gerar();
    const resultados = await Promise.all(
      Array.from({ length: 5 }, () => repositorio.reservar(nova(chave), agora)),
    );
    expect(resultados.filter((resultado) => resultado.tipo === 'reservada')).toHaveLength(1);
    expect(resultados.filter((resultado) => resultado.tipo === 'existente')).toHaveLength(4);
  });

  it('guarda a resposta e devolve o registro concluido', async () => {
    const chave = geradorId.gerar();
    const reserva = await repositorio.reservar(nova(chave), agora);
    if (reserva.tipo !== 'reservada') throw new Error('esperava reserva');
    await repositorio.concluir(reserva.id, 201, { id: 'r1', valorCentavos: 5000 });

    const repetida = await repositorio.reservar(nova(chave), agora);
    expect(repetida).toEqual({
      tipo: 'existente',
      registro: {
        id: reserva.id,
        hashRequisicao: 'hash-a',
        estado: 'CONCLUIDA',
        statusResposta: 201,
        corpoResposta: { id: 'r1', valorCentavos: 5000 },
      },
    });
  });

  it('assume chave vencida ou travada ha tempo demais com o mesmo hash', async () => {
    const vencida = geradorId.gerar();
    await repositorio.reservar(nova(vencida, { expiraEm: minutos(-1) }), minutos(-2));
    expect((await repositorio.reservar(nova(vencida), agora)).tipo).toBe('reservada');

    const travada = geradorId.gerar();
    await repositorio.reservar(nova(travada, { travadaAte: minutos(-1) }), minutos(-2));
    expect(
      (await repositorio.reservar(nova(travada, { hashRequisicao: 'outro' }), agora)).tipo,
    ).toBe('existente');
    expect((await repositorio.reservar(nova(travada), agora)).tipo).toBe('reservada');
  });

  it('remove a chave liberada e as vencidas', async () => {
    const liberada = geradorId.gerar();
    const reserva = await repositorio.reservar(nova(liberada), agora);
    if (reserva.tipo !== 'reservada') throw new Error('esperava reserva');
    await repositorio.remover(reserva.id);
    expect((await repositorio.reservar(nova(liberada), agora)).tipo).toBe('reservada');

    await repositorio.reservar(nova(geradorId.gerar(), { expiraEm: minutos(-1) }), minutos(-2));
    expect(await repositorio.removerVencidas(agora)).toBe(1);
    expect(await prisma.chaveIdempotencia.count()).toBe(1);
  });
});
