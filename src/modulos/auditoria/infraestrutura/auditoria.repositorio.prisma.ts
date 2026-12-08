import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  AuditoriaRepositorio,
  FiltroAuditoria,
  RegistroAuditoriaLido,
} from '../aplicacao/auditoria.repositorio';
import type { RegistroAuditoria } from '../dominio/registro-auditoria.entidade';

/** INSERT e consulta, no cliente da transação corrente (nunca UPDATE nem DELETE). */
@Injectable()
export class AuditoriaRepositorioPrisma implements AuditoriaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(registro: RegistroAuditoria): Promise<void> {
    const { conteudo } = registro;
    await this.transacao.cliente.$executeRaw`
      INSERT INTO auditoria
        (id, ocorrido_em, acao, ator_tipo, ator_id, organizacao_id, recurso_tipo, recurso_id,
         ip, rastreio, dados)
      VALUES
        (${registro.id}::uuid, ${registro.ocorridoEm}, ${conteudo.acao},
         ${conteudo.atorTipo}::tipo_ator_auditoria, ${conteudo.atorId ?? null}::uuid,
         ${conteudo.organizacaoId ?? null}::uuid, ${conteudo.recursoTipo},
         ${conteudo.recursoId ?? null}, ${conteudo.ip ?? null}, ${conteudo.rastreio ?? null},
         ${JSON.stringify(conteudo.dados)}::jsonb)`;
  }

  async listar(
    filtro: FiltroAuditoria,
  ): Promise<{ itens: RegistroAuditoriaLido[]; total: number }> {
    const where: Prisma.AuditoriaWhereInput = {
      ...(filtro.acao === undefined ? {} : { acao: filtro.acao }),
      ...(filtro.organizacaoId === undefined ? {} : { organizacaoId: filtro.organizacaoId }),
      ...(filtro.atorId === undefined ? {} : { atorId: filtro.atorId }),
      ...(filtro.recursoTipo === undefined ? {} : { recursoTipo: filtro.recursoTipo }),
      ...(filtro.recursoId === undefined ? {} : { recursoId: filtro.recursoId }),
      ...(filtro.inicio === undefined && filtro.fim === undefined
        ? {}
        : {
            ocorridoEm: {
              ...(filtro.inicio === undefined ? {} : { gte: filtro.inicio }),
              ...(filtro.fim === undefined ? {} : { lt: filtro.fim }),
            },
          }),
    };
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.auditoria.findMany({
        where,
        orderBy: [{ ocorridoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      this.transacao.cliente.auditoria.count({ where }),
    ]);
    return {
      itens: linhas.map((linha) => ({
        ...linha,
        dados:
          typeof linha.dados === 'object' && linha.dados !== null && !Array.isArray(linha.dados)
            ? { ...linha.dados }
            : {},
      })),
      total,
    };
  }
}
