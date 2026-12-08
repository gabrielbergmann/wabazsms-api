/**
 * Valores dos módulos donos usados nos filtros e nas respostas da plataforma (spec 010). São
 * repetidos aqui porque um módulo não importa o domínio de outro (regra de fronteiras); o teste
 * `administracao.contratos.spec.ts` confere que continuam iguais aos dos donos.
 */
export const NIVEIS_PEDIDO_PLATAFORMA = ['BRONZE', 'SILVER', 'GOLD'] as const;
export type NivelPedidoPlataforma = (typeof NIVEIS_PEDIDO_PLATAFORMA)[number];

export const STATUS_PEDIDO_PLATAFORMA = [
  'CRIADO',
  'AGUARDANDO_CODIGO',
  'CODIGO_RECEBIDO',
  'CONCLUIDO',
  'CANCELADO',
  'EXPIRADO',
] as const;
export type StatusPedidoPlataforma = (typeof STATUS_PEDIDO_PLATAFORMA)[number];

/** Pedidos ainda sem desfecho (contagem `emAndamento` do painel). */
export const STATUS_PEDIDO_EM_ANDAMENTO: readonly StatusPedidoPlataforma[] = [
  'CRIADO',
  'AGUARDANDO_CODIGO',
  'CODIGO_RECEBIDO',
];

export const TIPOS_LANCAMENTO_PLATAFORMA = [
  'CREDITO',
  'RESERVA',
  'CAPTURA',
  'LIBERACAO',
  'ESTORNO',
  'AJUSTE',
] as const;
export type TipoLancamentoPlataforma = (typeof TIPOS_LANCAMENTO_PLATAFORMA)[number];

export const TIPOS_REFERENCIA_PLATAFORMA = [
  'RECARGA',
  'PEDIDO',
  'LANDING_PUBLICACAO',
  'AJUSTE',
] as const;
export type TipoReferenciaPlataforma = (typeof TIPOS_REFERENCIA_PLATAFORMA)[number];

export const STATUS_RECARGA_PLATAFORMA = [
  'PENDENTE',
  'CONFIRMADA',
  'EXPIRADA',
  'FALHOU',
  'EM_ANALISE',
] as const;
export type StatusRecargaPlataforma = (typeof STATUS_RECARGA_PLATAFORMA)[number];

export const STATUS_LANDING_PLATAFORMA = [
  'RASCUNHO',
  'PUBLICADA',
  'VENCIDA',
  'RETIRADA',
  'APAGADA',
] as const;
export type StatusLandingPlataforma = (typeof STATUS_LANDING_PLATAFORMA)[number];

export const PRAZOS_LANDING_PLATAFORMA = [24, 48, 72] as const;
export type PrazoLandingPlataforma = (typeof PRAZOS_LANDING_PLATAFORMA)[number];

export const STATUS_ORGANIZACAO_PLATAFORMA = ['ATIVA', 'BLOQUEADA'] as const;
export type StatusOrganizacaoPlataforma = (typeof STATUS_ORGANIZACAO_PLATAFORMA)[number];

export const STATUS_USUARIO_PLATAFORMA = ['ATIVO', 'BLOQUEADO'] as const;
export type StatusUsuarioPlataforma = (typeof STATUS_USUARIO_PLATAFORMA)[number];

export const PERFIS_PLATAFORMA = ['SUPER_ADMIN', 'SUPORTE'] as const;
export type PerfilPlataforma = (typeof PERFIS_PLATAFORMA)[number];

export const CODIGOS_PROVEDOR_PLATAFORMA = [
  'SMS24H',
  'SVN',
  'CHIPSMS',
  'ONLINESIM',
  'SIMULADO',
] as const;
export type CodigoProvedorPlataforma = (typeof CODIGOS_PROVEDOR_PLATAFORMA)[number];

/** Página no formato do contrato (`{ itens, total, pagina, tamanho }`). */
export interface Pagina<T> {
  itens: T[];
  total: number;
  pagina: number;
  tamanho: number;
}
