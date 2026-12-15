import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type Tentativa as LinhaTentativa,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  EstatisticaProvedor,
  FiltroTentativas,
  ResumoProvedorPeriodo,
  ResumoTentativasPedido,
  TentativaComProvedor,
  TentativaRepositorio,
} from '../../aplicacao/portas/tentativa.repositorio';
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { type StatusTentativa, Tentativa } from '../../dominio/tentativa.entidade';
import { decimalParaMicro } from './decimal';

interface LinhaEstatistica {
  provedor_id: string;
  tentativas: number;
  com_codigo: number;
  sem_codigo: number;
  custo_sem_codigo: bigint;
}

/**
 * O que conta na taxa de entrega (ADR-006), uma vez só para a lista de provedores e o painel:
 * recebeu código, ou terminou sem ele por expiração, troca ou provedor. Cancelada pelo cliente
 * e em andamento ficam de fora.
 */
const COM_CODIGO = Prisma.sql`codigo_recebido_em IS NOT NULL`;
const SEM_CODIGO = Prisma.sql`(codigo_recebido_em IS NULL AND status = 'CANCELADA'
  AND motivo_encerramento IN ('EXPIRACAO', 'TROCA', 'PROVEDOR'))`;

/** Tentativas (ADR-001 da spec 005), no cliente da transação corrente. */
@Injectable()
export class TentativaRepositorioPrisma implements TentativaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(tentativa: Tentativa): Promise<void> {
    await this.transacao.cliente.tentativa.create({ data: paraLinha(tentativa) });
  }

  async salvar(tentativa: Tentativa): Promise<void> {
    const { id, ...dados } = paraLinha(tentativa);
    await this.transacao.cliente.tentativa.update({ where: { id }, data: dados });
  }

  async buscarPorId(id: string): Promise<Tentativa | null> {
    const linha = await this.transacao.cliente.tentativa.findUnique({ where: { id } });
    return linha === null ? null : paraDominio(linha);
  }

  async bloquearPorId(id: string): Promise<Tentativa | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM tentativas WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async buscarPorReferencia(
    provedorId: string,
    referenciaExterna: string,
  ): Promise<Tentativa | null> {
    const linha = await this.transacao.cliente.tentativa.findUnique({
      where: { provedorId_referenciaExterna: { provedorId, referenciaExterna } },
    });
    return linha === null ? null : paraDominio(linha);
  }

  async listarDoPedido(pedidoId: string): Promise<Tentativa[]> {
    const linhas = await this.transacao.cliente.tentativa.findMany({
      where: { pedidoId },
      orderBy: [{ ordem: 'asc' }, { criadoEm: 'asc' }],
    });
    return linhas.map(paraDominio);
  }

  async provedoresUsadosComNumero(pedidoId: string): Promise<string[]> {
    const linhas = await this.transacao.cliente.tentativa.findMany({
      where: { pedidoId, numeroObtidoEm: { not: null } },
      select: { provedorId: true },
      distinct: ['provedorId'],
    });
    return linhas.map((linha) => linha.provedorId);
  }

  /**
   * Por provedor, nas tentativas criadas desde `desde` que obtiveram número (ADR-006):
   * sucesso = recebeu código; falha = cancelada sem código por expiração, troca ou provedor.
   * O custo sem código soma todas as canceladas sem código (prejuízo provável, RF27).
   */
  async estatisticasDesde(desde: Date): Promise<Map<string, EstatisticaProvedor>> {
    const linhas = await this.transacao.cliente.$queryRaw<LinhaEstatistica[]>`
      SELECT provedor_id::text AS provedor_id,
             COUNT(*)::int AS tentativas,
             COUNT(*) FILTER (WHERE ${COM_CODIGO})::int AS com_codigo,
             COUNT(*) FILTER (WHERE ${SEM_CODIGO})::int AS sem_codigo,
             COALESCE(SUM(custo_brl_centavos) FILTER (
               WHERE codigo_recebido_em IS NULL AND status = 'CANCELADA'
             ), 0)::bigint AS custo_sem_codigo
        FROM tentativas
       WHERE criado_em >= ${desde} AND numero_obtido_em IS NOT NULL
       GROUP BY provedor_id`;
    return new Map(
      linhas.map((linha) => [
        linha.provedor_id,
        {
          tentativas: linha.tentativas,
          comCodigo: linha.com_codigo,
          semCodigo: linha.sem_codigo,
          custoSemCodigoBrlCentavos: linha.custo_sem_codigo,
        },
      ]),
    );
  }

  async listar(
    filtro: FiltroTentativas,
  ): Promise<{ itens: TentativaComProvedor[]; total: number }> {
    const where: Prisma.TentativaWhereInput = {
      ...(filtro.provedor === undefined ? {} : { provedor: { codigo: filtro.provedor } }),
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
      ...(filtro.organizacaoId === undefined ? {} : { organizacaoId: filtro.organizacaoId }),
      ...(filtro.pedidoId === undefined ? {} : { pedidoId: filtro.pedidoId }),
      ...(filtro.de === undefined && filtro.ate === undefined
        ? {}
        : {
            criadoEm: {
              ...(filtro.de === undefined ? {} : { gte: filtro.de }),
              ...(filtro.ate === undefined ? {} : { lte: filtro.ate }),
            },
          }),
    };
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.tentativa.findMany({
        where,
        include: { provedor: { select: { codigo: true } } },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      this.transacao.cliente.tentativa.count({ where }),
    ]);
    return {
      itens: linhas.map((linha) => ({
        tentativa: paraDominio(linha),
        provedor: linha.provedor.codigo,
      })),
      total,
    };
  }

  /** Só a tentativa com código tem custo: sem código, o fornecedor devolve o valor (ADR-011 da 010). */
  async custosPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, bigint>> {
    const linhas = await this.transacao.cliente.tentativa.findMany({
      where: { pedidoId: { in: [...pedidoIds] }, codigoRecebidoEm: { not: null } },
      select: { pedidoId: true, custoBrlCentavos: true, custoAdicionalBrlCentavos: true },
    });
    const custos = new Map<string, bigint>();
    for (const linha of linhas) {
      const custo = (linha.custoBrlCentavos ?? 0n) + linha.custoAdicionalBrlCentavos;
      custos.set(linha.pedidoId, (custos.get(linha.pedidoId) ?? 0n) + custo);
    }
    return custos;
  }

  /** Agregação com o índice `tentativas_provedor_criado_idx` (spec 010, RNF02). */
  async resumirPorProvedor(inicio: Date, fim: Date): Promise<Map<string, ResumoProvedorPeriodo>> {
    const linhas = await this.transacao.cliente.$queryRaw<
      {
        provedor_id: string;
        tentativas: number;
        sucessos: number;
        segundos: number;
        custo: bigint;
      }[]
    >`
      SELECT provedor_id::text AS provedor_id,
             COUNT(*) FILTER (WHERE ${COM_CODIGO} OR ${SEM_CODIGO})::int AS tentativas,
             COUNT(*) FILTER (WHERE ${COM_CODIGO})::int AS sucessos,
             COALESCE(FLOOR(SUM(EXTRACT(EPOCH FROM (codigo_recebido_em - numero_obtido_em)))
               FILTER (WHERE ${COM_CODIGO})), 0)::int AS segundos,
             COALESCE(SUM(COALESCE(custo_brl_centavos, 0) + custo_adicional_brl_centavos)
               FILTER (WHERE ${COM_CODIGO}), 0)::bigint AS custo
        FROM tentativas
       WHERE criado_em >= ${inicio} AND criado_em < ${fim} AND numero_obtido_em IS NOT NULL
       GROUP BY provedor_id`;
    return new Map(
      linhas.map((linha) => [
        linha.provedor_id,
        {
          tentativas: linha.tentativas,
          sucessos: linha.sucessos,
          segundosAteCodigo: linha.segundos,
          custoBrlCentavos: linha.custo,
        },
      ]),
    );
  }

  async resumirPorPedidos(
    pedidoIds: readonly string[],
  ): Promise<Map<string, ResumoTentativasPedido>> {
    const linhas = await this.transacao.cliente.tentativa.findMany({
      where: { pedidoId: { in: [...pedidoIds] } },
      select: {
        pedidoId: true,
        provedorId: true,
        ordem: true,
        codigoRecebidoEm: true,
        custoBrlCentavos: true,
        custoAdicionalBrlCentavos: true,
      },
      orderBy: [{ ordem: 'asc' }, { criadoEm: 'asc' }],
    });
    const resumos = new Map<string, ResumoTentativasPedido>();
    for (const linha of linhas) {
      const anterior = resumos.get(linha.pedidoId);
      const custo =
        linha.codigoRecebidoEm === null
          ? 0n
          : (linha.custoBrlCentavos ?? 0n) + linha.custoAdicionalBrlCentavos;
      resumos.set(linha.pedidoId, {
        tentativas: (anterior?.tentativas ?? 0) + 1,
        custoBrlCentavos: (anterior?.custoBrlCentavos ?? 0n) + custo,
        provedorFinalId: linha.provedorId,
      });
    }
    return resumos;
  }

  async listarEmAndamento(
    status: readonly StatusTentativa[],
    limite: number,
  ): Promise<Tentativa[]> {
    const linhas = await this.transacao.cliente.tentativa.findMany({
      where: { status: { in: [...status] } },
      orderBy: { atualizadoEm: 'asc' },
      take: limite,
    });
    return linhas.map(paraDominio);
  }

  async apagarCodigosAntigos(limite: Date, agora: Date): Promise<number> {
    const resultado = await this.transacao.cliente.tentativa.updateMany({
      where: {
        codigoRecebidoEm: { lt: limite },
        OR: [{ codigo: { not: null } }, { textoSms: { not: null } }],
      },
      data: { codigo: null, textoSms: null, codigosApagadosEm: agora },
    });
    return resultado.count;
  }
}

function paraDominio(linha: LinhaTentativa): Tentativa {
  return Tentativa.reconstituir({
    id: linha.id,
    pedidoId: linha.pedidoId,
    organizacaoId: linha.organizacaoId,
    provedorId: linha.provedorId,
    ordem: linha.ordem,
    premium: linha.premium,
    status: linha.status,
    motivoEncerramento: linha.motivoEncerramento,
    referenciaExterna: linha.referenciaExterna,
    numeroTelefone: linha.numeroTelefone,
    operadora: linha.operadora,
    custoCentavos: linha.custoCentavos,
    custoMoeda: linha.custoMoeda,
    cotacaoMicro:
      linha.cotacaoUsada === null ? null : decimalParaMicro(linha.cotacaoUsada.toFixed(6)),
    custoBrlCentavos: linha.custoBrlCentavos,
    custoAdicionalBrlCentavos: linha.custoAdicionalBrlCentavos,
    codigo: linha.codigo,
    textoSms: linha.textoSms,
    codigoRecebidoEm: linha.codigoRecebidoEm,
    codigoAtualizadoEm: linha.codigoAtualizadoEm,
    numeroObtidoEm: linha.numeroObtidoEm,
    prazoMaximoProvedorEm: linha.prazoMaximoProvedorEm,
    cancelavelApos: linha.cancelavelApos,
    novoSmsSolicitadoEm: linha.novoSmsSolicitadoEm,
    motivoFalha: linha.motivoFalha,
    finalizadaEm: linha.finalizadaEm,
    codigosApagadosEm: linha.codigosApagadosEm,
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
  });
}

function paraLinha(tentativa: Tentativa): Prisma.TentativaUncheckedCreateInput & { id: string } {
  const dados = tentativa.dados;
  return {
    id: dados.id,
    pedidoId: dados.pedidoId,
    organizacaoId: dados.organizacaoId,
    provedorId: dados.provedorId,
    ordem: dados.ordem,
    premium: dados.premium,
    status: dados.status,
    motivoEncerramento: dados.motivoEncerramento,
    referenciaExterna: dados.referenciaExterna,
    numeroTelefone: dados.numeroTelefone,
    operadora: dados.operadora,
    custoCentavos: dados.custoCentavos,
    custoMoeda: dados.custoMoeda,
    cotacaoUsada:
      dados.cotacaoMicro === null ? null : CotacaoDolar.formatarMicro(dados.cotacaoMicro),
    custoBrlCentavos: dados.custoBrlCentavos,
    custoAdicionalBrlCentavos: dados.custoAdicionalBrlCentavos,
    codigo: dados.codigo,
    textoSms: dados.textoSms,
    codigoRecebidoEm: dados.codigoRecebidoEm,
    codigoAtualizadoEm: dados.codigoAtualizadoEm,
    numeroObtidoEm: dados.numeroObtidoEm,
    prazoMaximoProvedorEm: dados.prazoMaximoProvedorEm,
    cancelavelApos: dados.cancelavelApos,
    novoSmsSolicitadoEm: dados.novoSmsSolicitadoEm,
    motivoFalha: dados.motivoFalha,
    finalizadaEm: dados.finalizadaEm,
    codigosApagadosEm: dados.codigosApagadosEm,
    criadoEm: dados.criadoEm,
    atualizadoEm: dados.atualizadoEm,
  };
}
