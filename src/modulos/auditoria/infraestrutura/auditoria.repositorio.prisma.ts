import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { AuditoriaRepositorio } from '../aplicacao/auditoria.repositorio';
import type { RegistroAuditoria } from '../dominio/registro-auditoria.entidade';

/** Só INSERT, no cliente da transação corrente. */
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
}
