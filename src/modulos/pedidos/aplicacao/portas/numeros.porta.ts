import type { NivelPedido } from '../../dominio/nivel';

export const NUMEROS_PORTA = Symbol('NUMEROS_PORTA');

export interface SolicitacaoNumero {
  pedidoId: string;
  organizacaoId: string;
  nivel: NivelPedido;
  ordemTentativa: number;
  precoVendaCentavos: bigint;
  prazoOrcamentoEm: Date;
}

/** Número entregue pela 005, sem nome nem custo de fornecedor. */
export interface NumeroObtido {
  tentativaId: string;
  numeroTelefone: string;
  ordem: number;
  cancelavelApos: Date;
  prazoMaximoProvedorEm: Date;
  suportaNovoSms: boolean;
}

export type StatusTentativaNumero =
  | 'COMPRANDO'
  | 'AGUARDANDO_CODIGO'
  | 'CODIGO_RECEBIDO'
  | 'CANCELAMENTO_PENDENTE'
  | 'CANCELADA'
  | 'CONCLUIDA'
  | 'FALHOU'
  | 'INCERTA';

/** Tentativa vista pelo pedido (contrato `TentativaVisao` da 005). */
export interface TentativaNumero {
  id: string;
  pedidoId: string;
  ordem: number;
  status: StatusTentativaNumero;
  numeroTelefone: string | null;
  codigo: string | null;
  codigoRecebidoEm: Date | null;
  cancelavelApos: Date | null;
  prazoMaximoProvedorEm: Date | null;
  suportaNovoSms: boolean;
}

export type MotivoCancelamentoNumero = 'CLIENTE' | 'EXPIRACAO' | 'TROCA';

export type ResultadoCancelamentoNumero =
  'CANCELADA' | 'CANCELAMENTO_PENDENTE' | 'CODIGO_JA_RECEBIDO';

/**
 * O que `pedidos` usa de `provedores` (casos de uso exportados pela 005). Toda chamada que fala
 * com o fornecedor roda fora de transação.
 */
export interface NumerosPorta {
  /** `null` quando nenhum fornecedor entregou número no orçamento. */
  solicitar(solicitacao: SolicitacaoNumero): Promise<NumeroObtido | null>;
  cancelar(
    tentativaId: string,
    motivo: MotivoCancelamentoNumero,
  ): Promise<ResultadoCancelamentoNumero>;
  concluir(tentativaId: string): Promise<void>;
  /** Recusa do fornecedor: `PEDIDO_NOVO_SMS_INDISPONIVEL`. */
  pedirNovoSms(tentativaId: string): Promise<void>;
  consultarTentativa(tentativaId: string): Promise<TentativaNumero>;
  listarTentativas(pedidoId: string): Promise<TentativaNumero[]>;
  /** Há candidato por nível com o preço informado; com `pedidoId`, exclui quem já deu número. */
  disponibilidade(
    precos: Partial<Record<NivelPedido, bigint>>,
    pedidoId?: string,
  ): Promise<Record<NivelPedido, boolean>>;
}
