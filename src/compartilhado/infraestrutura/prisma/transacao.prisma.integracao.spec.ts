import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { INestApplicationContext } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { limparBanco } from '../../../../test/integracao/limpar-banco';
import { AppModulo } from '../../../app.modulo';
import {
  PUBLICADOR_EVENTOS,
  type PublicadorEventos,
} from '../../aplicacao/publicador-eventos.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../aplicacao/registrador-auditoria.porta';
import { EventoDominio } from '../../dominio/evento-dominio';
import { PrismaServico } from './prisma.servico';
import { TransacaoPrisma } from './transacao.prisma';

class RecargaConfirmadaEvento extends EventoDominio {
  static readonly NOME = 'pagamentos.recarga_confirmada';
  readonly nome = RecargaConfirmadaEvento.NOME;

  constructor(readonly recargaId: string) {
    super(new Date());
  }
}

const auditoria = (acao: string) => ({
  acao,
  atorTipo: 'SISTEMA' as const,
  recursoTipo: 'recarga',
  dados: { senha: 'nao-pode-aparecer', valorCentavos: 5000 },
});

describe('TransacaoPrisma, eventos e auditoria (integracao)', () => {
  let app: INestApplicationContext;
  let prisma: PrismaServico;
  let transacao: TransacaoPrisma;
  let registrador: RegistradorAuditoria;
  let publicador: PublicadorEventos;
  let recebidos: string[];

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModulo] }).compile();
    app = await modulo.init();
    prisma = app.get(PrismaServico);
    transacao = app.get(TransacaoPrisma);
    registrador = app.get<RegistradorAuditoria>(REGISTRADOR_AUDITORIA);
    publicador = app.get<PublicadorEventos>(PUBLICADOR_EVENTOS);
    app.get(EventEmitter2).on(RecargaConfirmadaEvento.NOME, (evento: RecargaConfirmadaEvento) => {
      recebidos.push(evento.recargaId);
    });
  });

  beforeEach(async () => {
    recebidos = [];
    await limparBanco(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('aposConfirmar com chave guarda so a ultima acao da mesma chave (spec 004)', async () => {
    const ordem: string[] = [];
    await transacao.emTransacao(async () => {
      transacao.aposConfirmar(() => {
        ordem.push('saldo-1');
      }, 'carteira-x');
      transacao.aposConfirmar(() => {
        ordem.push('outra');
      });
      transacao.aposConfirmar(() => {
        ordem.push('saldo-2');
      }, 'carteira-x');
      await Promise.resolve();
    });
    expect(ordem).toEqual(['saldo-2', 'outra']);
  });

  it('confirma transacoes aninhadas juntas e entrega eventos so depois do commit', async () => {
    const ordem: string[] = [];
    await transacao.emTransacao(async () => {
      await registrador.registrar(auditoria('pagamentos.externa'));
      await transacao.emTransacao(async () => {
        await registrador.registrar(auditoria('pagamentos.interna'));
        publicador.publicar(new RecargaConfirmadaEvento('r1'));
        transacao.aposConfirmar(() => {
          ordem.push('apos-confirmar');
        });
      });
      expect(recebidos).toEqual([]);
      ordem.push('fim-da-transacao');
    });

    expect(ordem).toEqual(['fim-da-transacao', 'apos-confirmar']);
    expect(recebidos).toEqual(['r1']);
    const linhas = await prisma.auditoria.findMany({ orderBy: { acao: 'asc' } });
    expect(linhas.map((linha) => linha.acao)).toEqual(['pagamentos.externa', 'pagamentos.interna']);
    expect(linhas[0]?.dados).toEqual({ senha: '[REDIGIDO]', valorCentavos: 5000 });
  });

  it('desfaz tudo, sem eventos nem acoes posteriores, quando a transacao falha', async () => {
    let executou = false;
    await expect(
      transacao.emTransacao(async () => {
        await registrador.registrar(auditoria('pagamentos.desfeita'));
        publicador.publicar(new RecargaConfirmadaEvento('r2'));
        transacao.aposConfirmar(() => {
          executou = true;
        });
        throw new Error('falha no meio');
      }),
    ).rejects.toThrow('falha no meio');

    expect(await prisma.auditoria.count()).toBe(0);
    expect(recebidos).toEqual([]);
    expect(executou).toBe(false);
  });

  it('fora de transacao entrega o evento na hora', async () => {
    publicador.publicar(new RecargaConfirmadaEvento('r3'));
    await new Promise((resolver) => setImmediate(resolver));
    expect(recebidos).toEqual(['r3']);
  });

  it('a tabela de auditoria recusa UPDATE e DELETE', async () => {
    await registrador.registrar(auditoria('pagamentos.imutavel'));
    await expect(
      prisma.$executeRaw`UPDATE auditoria SET acao = 'pagamentos.alterada'`,
    ).rejects.toThrow(/imutavel/);
    await expect(prisma.$executeRaw`DELETE FROM auditoria`).rejects.toThrow(/imutavel/);
    expect(await prisma.auditoria.count()).toBe(1);
  });
});
