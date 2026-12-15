import { Inject, Injectable } from '@nestjs/common';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { SESSOES_EXTENSAO, type SessoesExtensaoPorta } from '../portas/sessoes-extensao.porta';

export interface DesconectarExtensaoEntrada {
  usuarioId: string;
  sessaoId: string;
  organizacaoId: string | null;
  ip: string;
  rastreio: string;
}

/** RF10 e RF15: encerra só a sessão do token usado. O acesso é cortado antes da auditoria. */
@Injectable()
export class DesconectarExtensaoCasoDeUso {
  constructor(
    @Inject(SESSOES_EXTENSAO) private readonly sessoes: SessoesExtensaoPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
  ) {}

  async executar(entrada: DesconectarExtensaoEntrada): Promise<void> {
    const { usuarioId, sessaoId, organizacaoId } = entrada;
    const { extensaoId } = await this.sessoes.encerrar({ usuarioId, sessaoId });
    await this.auditoria.registrar({
      acao: 'extensao.desconectada',
      atorTipo: 'USUARIO',
      atorId: usuarioId,
      ...(organizacaoId === null ? {} : { organizacaoId }),
      recursoTipo: 'sessao',
      recursoId: sessaoId,
      ip: entrada.ip,
      rastreio: entrada.rastreio,
      dados: { extensaoId },
    });
  }
}
