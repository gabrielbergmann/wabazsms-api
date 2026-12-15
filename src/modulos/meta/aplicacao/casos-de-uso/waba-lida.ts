import type { BmMeta, WabaMeta } from '../../dominio/conta-meta';
import type { WabaGraph } from '../portas/meta-graph.porta';

/** Permissão do token que diz quais WABAs ele acessa (`granular_scopes`). */
export const PERMISSAO_WABAS = 'whatsapp_business_management';

/** WABA lida da Meta, pronta para gravar na BM; a existente mantém id, situação e alertas. */
export function montarWaba(
  bm: BmMeta,
  lida: WabaGraph,
  existente: WabaMeta | null,
  gerarId: () => string,
  agora: Date,
): WabaMeta {
  return {
    ...(existente ?? {
      id: gerarId(),
      organizacaoId: bm.organizacaoId,
      metaWabaId: lida.id,
      situacaoConta: 'NORMAL',
      ultimoAlertaTipo: null,
      ultimoAlertaEm: null,
      sincronizadaEm: null,
      criadoEm: agora,
    }),
    bmId: bm.id,
    nome: lida.nome,
    saude: lida.saude,
    motivosSaude: lida.motivosSaude,
    limiteMensagens: lida.limiteMensagens,
    // A sincronização assina os webhooks de novo (ADR-021).
    webhooksAssinadosEm: null,
    atualizadoEm: agora,
  };
}
