/**
 * Representação pública de pedidos, preços e saldo (spec 009, RF13 e RF14): a mesma das rotas
 * do app (spec 006 e 004). Os valores são repetidos aqui porque um módulo não importa o
 * domínio nem a apresentação de outro (regra de fronteiras); o teste
 * `integracoes.contratos.spec.ts` confere que continuam iguais aos da 006.
 */
export const NIVEIS_PEDIDO_PUBLICO = ['BRONZE', 'SILVER', 'GOLD'] as const;
export type NivelPedidoPublico = (typeof NIVEIS_PEDIDO_PUBLICO)[number];

export const STATUS_PEDIDO_PUBLICO = [
  'CRIADO',
  'AGUARDANDO_CODIGO',
  'CODIGO_RECEBIDO',
  'CONCLUIDO',
  'CANCELADO',
  'EXPIRADO',
] as const;
export type StatusPedidoPublico = (typeof STATUS_PEDIDO_PUBLICO)[number];

export const MOTIVOS_CANCELAMENTO_PUBLICO = ['CLIENTE', 'SEM_NUMERO_DISPONIVEL'] as const;

export const TIPOS_EVENTO_PEDIDO_PUBLICO = [
  'CRIADO',
  'NUMERO_OBTIDO',
  'AGUARDANDO_CODIGO',
  'NOVO_NUMERO',
  'CODIGO_RECEBIDO',
  'NOVO_SMS_SOLICITADO',
  'NOVO_CODIGO_RECEBIDO',
  'CONCLUIDO',
  'CANCELADO',
  'EXPIRADO',
  'ESTORNADO',
] as const;

export const ORIGENS_PEDIDO_PUBLICO = ['APP', 'API'] as const;

export interface PedidoResumoPublico {
  id: string;
  nivel: NivelPedidoPublico;
  status: StatusPedidoPublico;
  precoCentavos: number;
  numeroTelefone: string | null;
  codigoRecebido: string | null;
  criadoPor: { usuarioId: string; nome: string };
  origem: (typeof ORIGENS_PEDIDO_PUBLICO)[number];
  criadoEm: string;
  finalizadoEm: string | null;
}

export interface PedidoPublico extends PedidoResumoPublico {
  motivoCancelamento: (typeof MOTIVOS_CANCELAMENTO_PUBLICO)[number] | null;
  codigoRecebidoEm: string | null;
  codigoApagado: boolean;
  janelaExpiraEm: string;
  tentativaPrazoEm: string | null;
  cancelavelApos: string | null;
  podeCancelar: boolean;
  podeSolicitarNovoSms: boolean;
  tentativaAtual: number;
  tentativasMaximas: number;
  ativacaoWaba: { wabaId: string; nomeExibicao: string } | null;
  estorno: { valorCentavos: number; estornadoEm: string } | null;
  linhaDoTempo: {
    tipo: (typeof TIPOS_EVENTO_PEDIDO_PUBLICO)[number];
    ocorridoEm: string;
    descricao: string;
  }[];
  atualizadoEm: string;
}

export interface PaginaPedidosPublicos {
  itens: PedidoResumoPublico[];
  total: number;
  pagina: number;
  tamanho: number;
}

export interface FiltroPedidosPublicos {
  pagina: number;
  tamanho: number;
  status?: readonly StatusPedidoPublico[];
  nivel?: NivelPedidoPublico;
  /** `AAAA-MM-DD`, dia de São Paulo (como na 006). */
  de?: string;
  ate?: string;
}

export interface PrecoPublico {
  nivel: NivelPedidoPublico;
  precoCentavos: number | null;
  disponivel: boolean;
}

export interface SaldoPublico {
  saldoDisponivelCentavos: number;
  saldoReservadoCentavos: number;
}

/** Quem age pela chave (ADR-003): organização e criador da chave, mais o id da chave. */
export interface AutorChaveApi {
  organizacaoId: string;
  usuarioId: string;
  chaveApiId: string;
  ip?: string;
  rastreio?: string;
}
