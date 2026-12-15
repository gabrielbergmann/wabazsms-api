import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  WabaMeta as LinhaWaba,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { WabaMetaRepositorio } from '../../aplicacao/portas/waba-meta.repositorio';
import type { MotivoSaude, WabaMeta } from '../../dominio/conta-meta';

const ORDEM = [{ criadoEm: 'asc' as const }, { id: 'asc' as const }];

type CamposWaba = Partial<Omit<WabaMeta, 'id' | 'organizacaoId'>>;

function motivoDaLinha(valor: Prisma.JsonValue): MotivoSaude[] {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) return [];
  const { entidade, codigo, descricao, solucao } = valor;
  if (typeof entidade !== 'string' || typeof descricao !== 'string') return [];
  return [
    {
      entidade,
      codigo: typeof codigo === 'number' ? codigo : null,
      descricao,
      solucao: typeof solucao === 'string' ? solucao : null,
    },
  ];
}

function daLinha(linha: LinhaWaba): WabaMeta {
  const { motivosSaude } = linha;
  return {
    ...linha,
    motivosSaude: Array.isArray(motivosSaude) ? motivosSaude.flatMap(motivoDaLinha) : [],
  };
}

const motivosParaLinha = (motivos: readonly MotivoSaude[]): Prisma.InputJsonArray =>
  motivos.map((motivo) => ({ ...motivo }));

/** WABAs das BMs (spec 007, `meta_wabas`), no cliente da transação corrente. */
@Injectable()
export class WabaMetaRepositorioPrisma implements WabaMetaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async buscarPorId(id: string): Promise<WabaMeta | null> {
    const linha = await this.transacao.cliente.wabaMeta.findUnique({ where: { id } });
    return linha === null ? null : daLinha(linha);
  }

  async buscarDaOrganizacao(organizacaoId: string, id: string): Promise<WabaMeta | null> {
    const linha = await this.transacao.cliente.wabaMeta.findFirst({ where: { id, organizacaoId } });
    return linha === null ? null : daLinha(linha);
  }

  async buscarPorMetaId(organizacaoId: string, metaWabaId: string): Promise<WabaMeta | null> {
    const linha = await this.transacao.cliente.wabaMeta.findUnique({
      where: { organizacaoId_metaWabaId: { organizacaoId, metaWabaId } },
    });
    return linha === null ? null : daLinha(linha);
  }

  async listarDaBm(bmId: string): Promise<WabaMeta[]> {
    return this.listar({ bmId });
  }

  async listarDaOrganizacao(organizacaoId: string): Promise<WabaMeta[]> {
    return this.listar({ organizacaoId });
  }

  async listarPorMetaId(metaWabaId: string): Promise<WabaMeta[]> {
    return this.listar({ metaWabaId });
  }

  async salvar(waba: WabaMeta): Promise<void> {
    const linha = { ...waba, motivosSaude: motivosParaLinha(waba.motivosSaude) };
    const { id, ...dados } = linha;
    await this.transacao.cliente.wabaMeta.upsert({ where: { id }, create: linha, update: dados });
  }

  async apagarDaBmExceto(bmId: string, metaWabaIds: readonly string[]): Promise<void> {
    await this.transacao.cliente.wabaMeta.deleteMany({
      where: {
        bmId,
        metaWabaId: { notIn: [...metaWabaIds] },
        ativacoes: { none: { status: 'EM_ANDAMENTO' } },
      },
    });
  }

  async atualizar(id: string, campos: CamposWaba): Promise<void> {
    const { motivosSaude, ...dados } = campos;
    await this.transacao.cliente.wabaMeta.update({
      where: { id },
      data: {
        ...dados,
        ...(motivosSaude === undefined ? {} : { motivosSaude: motivosParaLinha(motivosSaude) }),
      },
    });
  }

  private async listar(where: Prisma.WabaMetaWhereInput): Promise<WabaMeta[]> {
    const linhas = await this.transacao.cliente.wabaMeta.findMany({ where, orderBy: ORDEM });
    return linhas.map(daLinha);
  }
}
