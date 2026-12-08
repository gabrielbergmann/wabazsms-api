import type { RegistradorAuditoria } from '../../../compartilhado/aplicacao/registrador-auditoria.porta';

/** Quem age na plataforma: o usuário da sessão, com IP e rastreio para a auditoria (RF05). */
export interface AtorPlataforma {
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * Grava a auditoria `plataforma.*` (ou `carteira.estorno_manual`) com autor, IP e rastreio do
 * ator, na transação corrente (RF05).
 */
export async function auditarPlataforma(
  auditoria: RegistradorAuditoria,
  ator: AtorPlataforma,
  registro: {
    acao: string;
    recursoTipo: string;
    recursoId: string;
    organizacaoId?: string;
    dados: Record<string, unknown>;
  },
): Promise<void> {
  await auditoria.registrar({
    acao: registro.acao,
    atorTipo: 'USUARIO',
    atorId: ator.usuarioId,
    ...(registro.organizacaoId === undefined ? {} : { organizacaoId: registro.organizacaoId }),
    recursoTipo: registro.recursoTipo,
    recursoId: registro.recursoId,
    ...(ator.ip === undefined ? {} : { ip: ator.ip }),
    ...(ator.rastreio === undefined ? {} : { rastreio: ator.rastreio }),
    dados: registro.dados,
  });
}
