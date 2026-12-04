import type { GerenciadorTransacao } from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import type { PublicadorTempoReal } from '../../../../compartilhado/aplicacao/tempo-real.porta';

/** Evento SSE `organizacao.atualizada` depois do commit (RF08, RF15): o app recarrega a sessão. */
export function publicarOrganizacaoAtualizada(
  transacao: GerenciadorTransacao,
  tempoReal: PublicadorTempoReal,
  organizacaoId: string,
): void {
  transacao.aposConfirmar(() =>
    tempoReal.publicar(organizacaoId, {
      tipo: 'organizacao.atualizada',
      dados: { id: organizacaoId },
    }),
  );
}
