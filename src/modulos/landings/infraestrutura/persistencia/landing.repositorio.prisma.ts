import { Injectable } from '@nestjs/common';
import {
  type Landing as LinhaLanding,
  Prisma,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  FiltroLandings,
  LandingRepositorio,
  PaginaLandings,
} from '../../aplicacao/portas/landing.repositorio';
import { type DadosLanding, VERSAO_DADOS_LANDING } from '../../dominio/dados-landing';
import { Landing } from '../../dominio/landing.entidade';
import { LandingErros } from '../../dominio/landing.erros';
import { dadosLandingEsquema } from '../../apresentacao/landings.esquemas';

/**
 * Conteúdo do `jsonb` validado pelo mesmo esquema estrito da entrada (ADR-004): um `dados`
 * fora do formato (gravado à mão, versão desconhecida) falha alto em vez de chegar ao HTML.
 */
export function dadosDaLinha(
  linha: Pick<LinhaLanding, 'id' | 'dados' | 'versaoDados'>,
): DadosLanding {
  if (linha.versaoDados !== VERSAO_DADOS_LANDING) {
    throw new Error(
      `landing ${linha.id}: versão de dados ${String(linha.versaoDados)} desconhecida`,
    );
  }
  const resultado = dadosLandingEsquema.safeParse(linha.dados);
  if (!resultado.success) throw new Error(`landing ${linha.id}: dados fora do formato`);
  return resultado.data;
}

export function landingDaLinha(linha: LinhaLanding): Landing {
  return Landing.reconstituir({
    id: linha.id,
    organizacaoId: linha.organizacaoId,
    nome: linha.nome,
    slug: linha.slug,
    status: linha.status,
    dados: dadosDaLinha(linha),
    versaoDados: linha.versaoDados,
    publicadaPrimeiraVezEm: linha.publicadaPrimeiraVezEm,
    venceEm: linha.venceEm,
    vencidaEm: linha.vencidaEm,
    avisoVencimentoPara: linha.avisoVencimentoPara,
    retiradaEm: linha.retiradaEm,
    retiradaMotivo: linha.retiradaMotivo,
    retiradaPorUsuarioId: linha.retiradaPorUsuarioId,
    apagadaEm: linha.apagadaEm,
    criadoPorUsuarioId: linha.criadoPorUsuarioId,
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
  });
}

function dadosDaLanding(landing: Landing): Prisma.LandingUncheckedCreateInput {
  const props = landing.paraProps();
  return {
    id: props.id,
    organizacaoId: props.organizacaoId,
    nome: props.nome,
    slug: props.slug,
    status: props.status,
    // Ida e volta pelo JSON tira as chaves `undefined` (o `jsonb` não as representa).
    dados: JSON.parse(JSON.stringify(props.dados)) as Prisma.InputJsonObject,
    versaoDados: props.versaoDados,
    publicadaPrimeiraVezEm: props.publicadaPrimeiraVezEm,
    venceEm: props.venceEm,
    vencidaEm: props.vencidaEm,
    avisoVencimentoPara: props.avisoVencimentoPara,
    retiradaEm: props.retiradaEm,
    retiradaMotivo: props.retiradaMotivo,
    retiradaPorUsuarioId: props.retiradaPorUsuarioId,
    apagadaEm: props.apagadaEm,
    criadoPorUsuarioId: props.criadoPorUsuarioId,
    criadoEm: props.criadoEm,
    atualizadoEm: props.atualizadoEm,
  };
}

/** Slug repetido entre as não apagadas: a restrição `landings_slug_uq` decide na corrida. */
async function comSlugUnico(operacao: () => Promise<unknown>): Promise<void> {
  try {
    await operacao();
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
      throw LandingErros.slugIndisponivel();
    }
    throw erro;
  }
}

function filtroStatus(filtro: FiltroLandings): Prisma.LandingWhereInput {
  switch (filtro.status) {
    case undefined:
      return { status: { not: 'APAGADA' } };
    case 'PUBLICADA':
      return { status: 'PUBLICADA', venceEm: { gt: filtro.agora } };
    case 'VENCIDA':
      return {
        OR: [{ status: 'VENCIDA' }, { status: 'PUBLICADA', venceEm: { lte: filtro.agora } }],
      };
    default:
      return { status: filtro.status };
  }
}

/** Landings (spec 008), no cliente da transação corrente. Bloqueio em `$queryRaw`. */
@Injectable()
export class LandingRepositorioPrisma implements LandingRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(landing: Landing): Promise<void> {
    await comSlugUnico(() =>
      this.transacao.cliente.landing.create({ data: dadosDaLanding(landing) }),
    );
  }

  async salvar(landing: Landing): Promise<void> {
    const { id, ...dados } = dadosDaLanding(landing);
    await comSlugUnico(() => this.transacao.cliente.landing.update({ where: { id }, data: dados }));
  }

  async buscarPorId(id: string): Promise<Landing | null> {
    const linha = await this.transacao.cliente.landing.findUnique({ where: { id } });
    return linha === null ? null : landingDaLinha(linha);
  }

  async bloquearPorId(id: string): Promise<Landing | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM landings WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async buscarPorSlug(slug: string): Promise<Landing | null> {
    const linha = await this.transacao.cliente.landing.findUnique({ where: { slug } });
    return linha === null ? null : landingDaLinha(linha);
  }

  async slugEmUso(slug: string): Promise<boolean> {
    const linha = await this.transacao.cliente.landing.findUnique({
      where: { slug },
      select: { id: true },
    });
    return linha !== null;
  }

  contarNaoApagadas(organizacaoId: string): Promise<number> {
    return this.transacao.cliente.landing.count({
      where: { organizacaoId, status: { not: 'APAGADA' } },
    });
  }

  async listar(filtro: FiltroLandings): Promise<PaginaLandings> {
    const where: Prisma.LandingWhereInput = {
      ...(filtro.organizacaoId === undefined ? {} : { organizacaoId: filtro.organizacaoId }),
      ...(filtro.slug === undefined ? {} : { slug: { contains: filtro.slug.toLowerCase() } }),
      ...filtroStatus(filtro),
    };
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.landing.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      this.transacao.cliente.landing.count({ where }),
    ]);
    return { itens: linhas.map(landingDaLinha), total };
  }

  async publicadasVencidas(agora: Date, limite: number): Promise<Landing[]> {
    const linhas = await this.transacao.cliente.landing.findMany({
      where: { status: 'PUBLICADA', venceEm: { lte: agora } },
      orderBy: { venceEm: 'asc' },
      take: limite,
    });
    return linhas.map(landingDaLinha);
  }

  async publicadasParaAvisar(agora: Date, ate: Date, limite: number): Promise<Landing[]> {
    const ids = await this.transacao.cliente.$queryRaw<{ id: string }[]>`
      SELECT id FROM landings
      WHERE status = 'PUBLICADA'::status_landing
        AND vence_em > ${agora} AND vence_em <= ${ate}
        AND aviso_vencimento_para IS DISTINCT FROM vence_em
      ORDER BY vence_em
      LIMIT ${limite}`;
    if (ids.length === 0) return [];
    const linhas = await this.transacao.cliente.landing.findMany({
      where: { id: { in: ids.map((linha) => linha.id) } },
      orderBy: { venceEm: 'asc' },
    });
    return linhas.map(landingDaLinha);
  }

  async comRetencaoVencida(limite: Date, quantidade: number): Promise<Landing[]> {
    const linhas = await this.transacao.cliente.landing.findMany({
      where: {
        OR: [
          { status: 'VENCIDA', vencidaEm: { lt: limite } },
          { status: 'RETIRADA', retiradaEm: { lt: limite } },
        ],
      },
      orderBy: { atualizadoEm: 'asc' },
      take: quantidade,
    });
    return linhas.map(landingDaLinha);
  }
}
