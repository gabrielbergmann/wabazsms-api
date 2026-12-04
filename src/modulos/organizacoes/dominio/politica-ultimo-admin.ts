import type { PerfilMembro } from './membro.entidade';
import { OrganizacoesErros } from './organizacoes.erros';

export type AcaoSobreMembro =
  | { tipo: 'ALTERAR_PERFIL'; novoPerfil: PerfilMembro }
  | { tipo: 'DESATIVAR' }
  | { tipo: 'REMOVER' };

/**
 * Regra do último Admin (RF-ORG-05, RF14 da spec 003): nenhuma ação pode deixar a organização
 * sem membro `ADMIN` `ATIVO` com usuário `ATIVO`, nem quando o Admin age sobre si mesmo. Quem
 * chama conta os Admins com a linha da organização bloqueada (ADR-006).
 *
 * @param adminsAtivos ids dos membros `ADMIN` `ATIVO` cujo usuário está `ATIVO`.
 */
export function verificarUltimoAdmin(
  adminsAtivos: readonly string[],
  membroAlvoId: string,
  acao: AcaoSobreMembro,
): void {
  if (!adminsAtivos.includes(membroAlvoId)) return;
  if (acao.tipo === 'ALTERAR_PERFIL' && acao.novoPerfil === 'ADMIN') return;
  if (adminsAtivos.length <= 1) throw OrganizacoesErros.semAdminAtivo();
}
