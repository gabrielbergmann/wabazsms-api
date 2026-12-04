import type { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ehValorDeRecargaPermitido } from '../../../compartilhado/dominio/limites-recarga';
import { PagamentosErros } from './pagamentos.erros';

export const STATUS_RECARGA = [
  'PENDENTE',
  'CONFIRMADA',
  'EXPIRADA',
  'FALHOU',
  'EM_ANALISE',
] as const;
export type StatusRecarga = (typeof STATUS_RECARGA)[number];

export const ADAPTADORES_PIX = ['MERCADO_PAGO', 'SIMULADO'] as const;
export type AdaptadorPix = (typeof ADAPTADORES_PIX)[number];

/** Dados do Pix devolvidos pelo gateway na criação da cobrança. */
export interface DadosCobranca {
  referenciaGateway: string;
  pagamentoGatewayId: string | null;
  copiaECola: string | null;
  qrCodeBase64: string | null;
  linkPagamento: string | null;
  expiraEm: Date | null;
  /** Último `status/status_detail` do gateway. */
  situacaoGateway: string;
}

export interface PropsRecarga {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  valor: Dinheiro;
  status: StatusRecarga;
  adaptador: AdaptadorPix;
  referenciaGateway: string | null;
  pagamentoGatewayId: string | null;
  copiaECola: string | null;
  qrCodeBase64: string | null;
  linkPagamento: string | null;
  expiraEm: Date | null;
  confirmadaEm: Date | null;
  valorPago: Dinheiro | null;
  situacaoGateway: string | null;
  motivoAnalise: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovaRecarga {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  valor: Dinheiro;
  adaptador: AdaptadorPix;
  agora: Date;
}

/**
 * Recarga da carteira (RF-CAR-02 a RF-CAR-05). Nasce `PENDENTE`; a conciliação decide o
 * destino (`decidirConciliacao`) e a entidade só aplica a transição.
 */
export class Recarga {
  private props: PropsRecarga;

  private constructor(props: PropsRecarga) {
    this.props = { ...props };
  }

  /** RF19: valor de R$ 10,00 a R$ 2.000,00 (RF-CAR-02). */
  static criar(nova: NovaRecarga): Recarga {
    if (!ehValorDeRecargaPermitido(nova.valor)) throw PagamentosErros.recargaForaDoLimite();
    return new Recarga({
      id: nova.id,
      organizacaoId: nova.organizacaoId,
      usuarioId: nova.usuarioId,
      valor: nova.valor,
      status: 'PENDENTE',
      adaptador: nova.adaptador,
      referenciaGateway: null,
      pagamentoGatewayId: null,
      copiaECola: null,
      qrCodeBase64: null,
      linkPagamento: null,
      expiraEm: null,
      confirmadaEm: null,
      valorPago: null,
      situacaoGateway: null,
      motivoAnalise: null,
      criadoEm: nova.agora,
      atualizadoEm: nova.agora,
    });
  }

  static reconstituir(props: PropsRecarga): Recarga {
    return new Recarga(props);
  }

  get id(): string {
    return this.props.id;
  }

  get organizacaoId(): string {
    return this.props.organizacaoId;
  }

  get usuarioId(): string {
    return this.props.usuarioId;
  }

  get valor(): Dinheiro {
    return this.props.valor;
  }

  get status(): StatusRecarga {
    return this.props.status;
  }

  get adaptador(): AdaptadorPix {
    return this.props.adaptador;
  }

  get referenciaGateway(): string | null {
    return this.props.referenciaGateway;
  }

  /** O app mostra o Pix quando já há Copia e Cola. */
  get temDadosPix(): boolean {
    return this.props.copiaECola !== null;
  }

  /** RF30: só a recarga pendente do Pix simulado aceita a simulação. */
  get simulavel(): boolean {
    return this.props.adaptador === 'SIMULADO' && this.props.status === 'PENDENTE';
  }

  paraProps(): Readonly<PropsRecarga> {
    return this.props;
  }

  /**
   * Guarda a cobrança criada ou recuperada. Não troca a referência já gravada (a mesma
   * chave de idempotência devolve a mesma order) nem mexe no status.
   */
  registrarCobranca(dados: DadosCobranca, agora: Date): void {
    this.props = {
      ...this.props,
      referenciaGateway: this.props.referenciaGateway ?? dados.referenciaGateway,
      pagamentoGatewayId: dados.pagamentoGatewayId ?? this.props.pagamentoGatewayId,
      copiaECola: dados.copiaECola ?? this.props.copiaECola,
      qrCodeBase64: dados.qrCodeBase64 ?? this.props.qrCodeBase64,
      linkPagamento: dados.linkPagamento ?? this.props.linkPagamento,
      expiraEm: dados.expiraEm ?? this.props.expiraEm,
      situacaoGateway: dados.situacaoGateway,
      atualizadoEm: agora,
    };
  }

  /** RF22 a RF25: o crédito foi lançado na carteira. */
  confirmar(valorPago: Dinheiro, situacaoGateway: string, agora: Date): void {
    this.props = {
      ...this.props,
      status: 'CONFIRMADA',
      valorPago,
      confirmadaEm: agora,
      situacaoGateway,
      atualizadoEm: agora,
    };
  }

  /** RF26: conferência manual; nada é creditado nem debitado automaticamente. */
  colocarEmAnalise(
    motivo: string,
    valorPago: Dinheiro | null,
    situacaoGateway: string,
    agora: Date,
  ): void {
    this.props = {
      ...this.props,
      status: 'EM_ANALISE',
      motivoAnalise: motivo,
      valorPago: valorPago ?? this.props.valorPago,
      situacaoGateway,
      atualizadoEm: agora,
    };
  }

  /** RF20 e conciliação: a cobrança não pôde ser criada ou o gateway a recusou. */
  falhar(situacaoGateway: string | null, agora: Date): void {
    this.props = {
      ...this.props,
      status: 'FALHOU',
      situacaoGateway: situacaoGateway ?? this.props.situacaoGateway,
      atualizadoEm: agora,
    };
  }

  /** RF27: order expirada ou cancelada. */
  expirar(situacaoGateway: string, agora: Date): void {
    this.props = { ...this.props, status: 'EXPIRADA', situacaoGateway, atualizadoEm: agora };
  }
}
