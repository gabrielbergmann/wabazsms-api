import type { Dinheiro, Moeda } from '../../../compartilhado/dominio/dinheiro';
import type { CategoriaErroProvedor } from './erro-provedor';

export const STATUS_TENTATIVA = [
  'COMPRANDO',
  'AGUARDANDO_CODIGO',
  'CODIGO_RECEBIDO',
  'CANCELAMENTO_PENDENTE',
  'CANCELADA',
  'CONCLUIDA',
  'FALHOU',
  'INCERTA',
] as const;

export type StatusTentativa = (typeof STATUS_TENTATIVA)[number];

export const MOTIVOS_ENCERRAMENTO = ['CLIENTE', 'EXPIRACAO', 'TROCA', 'PROVEDOR'] as const;

export type MotivoEncerramento = (typeof MOTIVOS_ENCERRAMENTO)[number];

export interface PropsTentativa {
  id: string;
  pedidoId: string;
  organizacaoId: string;
  provedorId: string;
  ordem: number;
  premium: boolean;
  status: StatusTentativa;
  motivoEncerramento: MotivoEncerramento | null;
  referenciaExterna: string | null;
  numeroTelefone: string | null;
  operadora: string | null;
  custoCentavos: bigint | null;
  custoMoeda: Moeda | null;
  /** Cotação usada na conversão, em micro-unidades (null para custo em real). */
  cotacaoMicro: bigint | null;
  custoBrlCentavos: bigint | null;
  custoAdicionalBrlCentavos: bigint;
  codigo: string | null;
  textoSms: string | null;
  codigoRecebidoEm: Date | null;
  codigoAtualizadoEm: Date | null;
  numeroObtidoEm: Date | null;
  prazoMaximoProvedorEm: Date | null;
  cancelavelApos: Date | null;
  novoSmsSolicitadoEm: Date | null;
  motivoFalha: CategoriaErroProvedor | null;
  finalizadaEm: Date | null;
  codigosApagadosEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NumeroObtido {
  referenciaExterna: string;
  numeroTelefone: string;
  operadora: string | null;
  custo: Dinheiro;
  custoBrl: Dinheiro;
  cotacaoMicro: bigint | null;
  cancelamentoMinimoSegundos: number;
  janelaMaximaSegundos: number;
}

export interface ResultadoCodigo {
  mudou: boolean;
  primeiroCodigo: boolean;
}

const ESPERANDO_CODIGO: ReadonlySet<StatusTentativa> = new Set([
  'AGUARDANDO_CODIGO',
  'CODIGO_RECEBIDO',
  'CANCELAMENTO_PENDENTE',
]);

/**
 * Uma compra de número num fornecedor (ADR-001: pertence ao módulo provedores). Máquina de
 * estados da spec 005; cada método valida o estado de origem e devolve se algo mudou, para
 * os casos de uso chamados por fila serem idempotentes.
 */
export class Tentativa {
  private constructor(private props: PropsTentativa) {}

  static iniciarCompra(dados: {
    id: string;
    pedidoId: string;
    organizacaoId: string;
    provedorId: string;
    ordem: number;
    premium: boolean;
    agora: Date;
  }): Tentativa {
    return new Tentativa({
      id: dados.id,
      pedidoId: dados.pedidoId,
      organizacaoId: dados.organizacaoId,
      provedorId: dados.provedorId,
      ordem: dados.ordem,
      premium: dados.premium,
      status: 'COMPRANDO',
      motivoEncerramento: null,
      referenciaExterna: null,
      numeroTelefone: null,
      operadora: null,
      custoCentavos: null,
      custoMoeda: null,
      cotacaoMicro: null,
      custoBrlCentavos: null,
      custoAdicionalBrlCentavos: 0n,
      codigo: null,
      textoSms: null,
      codigoRecebidoEm: null,
      codigoAtualizadoEm: null,
      numeroObtidoEm: null,
      prazoMaximoProvedorEm: null,
      cancelavelApos: null,
      novoSmsSolicitadoEm: null,
      motivoFalha: null,
      finalizadaEm: null,
      codigosApagadosEm: null,
      criadoEm: dados.agora,
      atualizadoEm: dados.agora,
    });
  }

  static reconstituir(props: PropsTentativa): Tentativa {
    return new Tentativa({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get status(): StatusTentativa {
    return this.props.status;
  }

  get dados(): Readonly<PropsTentativa> {
    return this.props;
  }

  /** Compra respondida com número (RF13). */
  registrarNumero(numero: NumeroObtido, agora: Date): void {
    this.exigirStatus('COMPRANDO');
    this.atualizar(agora, {
      status: 'AGUARDANDO_CODIGO',
      referenciaExterna: numero.referenciaExterna,
      numeroTelefone: numero.numeroTelefone,
      operadora: numero.operadora,
      custoCentavos: numero.custo.centavos,
      custoMoeda: numero.custo.moeda,
      cotacaoMicro: numero.cotacaoMicro,
      custoBrlCentavos: numero.custoBrl.centavos,
      numeroObtidoEm: agora,
      cancelavelApos: somarSegundos(agora, numero.cancelamentoMinimoSegundos),
      prazoMaximoProvedorEm: somarSegundos(agora, numero.janelaMaximaSegundos),
    });
  }

  /** Compra recusada pelo fornecedor (RF12). */
  registrarFalhaCompra(categoria: CategoriaErroProvedor, agora: Date): void {
    this.exigirStatus('COMPRANDO');
    this.atualizar(agora, { status: 'FALHOU', motivoFalha: categoria, finalizadaEm: agora });
  }

  /** Compra sem resposta no tempo limite (RF14): pode ter sido cobrada sem número conhecido. */
  marcarIncerta(agora: Date, categoria: CategoriaErroProvedor = 'INDISPONIVEL'): boolean {
    if (this.props.status !== 'COMPRANDO') return false;
    this.atualizar(agora, { status: 'INCERTA', motivoFalha: categoria, finalizadaEm: agora });
    return true;
  }

  /**
   * Código lido no fornecedor (RF18). Código igual ao atual não muda nada; o primeiro horário
   * fica em `codigoRecebidoEm`. Tentativa já encerrada descarta o código (risco aceito na spec).
   */
  registrarCodigo(codigo: string, textoSms: string | null, agora: Date): ResultadoCodigo {
    if (!ESPERANDO_CODIGO.has(this.props.status) || this.props.codigo === codigo) {
      return { mudou: false, primeiroCodigo: false };
    }
    const primeiroCodigo = this.props.codigoRecebidoEm === null;
    this.atualizar(agora, {
      status: 'CODIGO_RECEBIDO',
      codigo,
      textoSms,
      codigoRecebidoEm: this.props.codigoRecebidoEm ?? agora,
      codigoAtualizadoEm: agora,
    });
    return { mudou: true, primeiroCodigo };
  }

  /** O fornecedor cancelou ou venceu a tentativa sem código (RF19). */
  encerrarPeloProvedor(agora: Date): boolean {
    if (this.props.status === 'AGUARDANDO_CODIGO') {
      this.atualizar(agora, {
        status: 'CANCELADA',
        motivoEncerramento: 'PROVEDOR',
        finalizadaEm: agora,
      });
      return true;
    }
    if (this.props.status === 'CANCELAMENTO_PENDENTE') {
      this.atualizar(agora, { status: 'CANCELADA', finalizadaEm: agora });
      return true;
    }
    return false;
  }

  /** Cancelamento confirmado pelo fornecedor (RF20). */
  cancelar(motivo: MotivoEncerramento, agora: Date): boolean {
    if (
      this.props.status !== 'AGUARDANDO_CODIGO' &&
      this.props.status !== 'CANCELAMENTO_PENDENTE'
    ) {
      return false;
    }
    this.atualizar(agora, {
      status: 'CANCELADA',
      motivoEncerramento: this.props.motivoEncerramento ?? motivo,
      finalizadaEm: agora,
    });
    return true;
  }

  /** O fornecedor ainda não aceita cancelar (tempo mínimo) ou falhou: repete depois (RF20). */
  marcarCancelamentoPendente(motivo: MotivoEncerramento, agora: Date): boolean {
    if (this.props.status !== 'AGUARDANDO_CODIGO') {
      return this.props.status === 'CANCELAMENTO_PENDENTE';
    }
    this.atualizar(agora, { status: 'CANCELAMENTO_PENDENTE', motivoEncerramento: motivo });
    return true;
  }

  /** Conclusão no fornecedor depois do código (RF21). */
  concluir(agora: Date): boolean {
    if (this.props.status !== 'CODIGO_RECEBIDO') return false;
    this.atualizar(agora, { status: 'CONCLUIDA', finalizadaEm: agora });
    return true;
  }

  /** Novo SMS pedido ao fornecedor (RF22), com o custo adicional estimado em reais. */
  registrarNovoSms(custoAdicionalBrlCentavos: bigint, agora: Date): void {
    this.exigirStatus('CODIGO_RECEBIDO');
    this.atualizar(agora, {
      novoSmsSolicitadoEm: agora,
      custoAdicionalBrlCentavos: this.props.custoAdicionalBrlCentavos + custoAdicionalBrlCentavos,
    });
  }

  /** Pode pedir novo SMS: código recebido e dentro do prazo do fornecedor. */
  podePedirNovoSms(agora: Date): boolean {
    return this.props.status === 'CODIGO_RECEBIDO' && this.dentroDoPrazo(agora);
  }

  /**
   * Precisa de consulta periódica (RF17): aguardando o primeiro código, ou um novo SMS pedido
   * depois do último código, sempre dentro do prazo do fornecedor.
   */
  precisaConsultar(agora: Date): boolean {
    if (!this.dentroDoPrazo(agora)) return false;
    if (this.props.status === 'AGUARDANDO_CODIGO') return true;
    const { novoSmsSolicitadoEm, codigoAtualizadoEm } = this.props;
    return (
      this.props.status === 'CODIGO_RECEBIDO' &&
      novoSmsSolicitadoEm !== null &&
      (codigoAtualizadoEm === null || novoSmsSolicitadoEm > codigoAtualizadoEm)
    );
  }

  dentroDoPrazo(agora: Date): boolean {
    return this.props.prazoMaximoProvedorEm !== null && agora < this.props.prazoMaximoProvedorEm;
  }

  private exigirStatus(esperado: StatusTentativa): void {
    if (this.props.status !== esperado) {
      throw new ErroTransicaoTentativa(this.props.status, esperado);
    }
  }

  private atualizar(agora: Date, mudancas: Partial<PropsTentativa>): void {
    this.props = { ...this.props, ...mudancas, atualizadoEm: agora };
  }
}

/** Transição inválida da máquina de estados: erro de programação, não de negócio. */
export class ErroTransicaoTentativa extends Error {
  override readonly name = 'ErroTransicaoTentativa';

  constructor(atual: StatusTentativa, esperado: StatusTentativa) {
    super(`tentativa em ${atual}, esperado ${esperado}`);
  }
}

function somarSegundos(data: Date, segundos: number): Date {
  return new Date(data.getTime() + segundos * 1000);
}
