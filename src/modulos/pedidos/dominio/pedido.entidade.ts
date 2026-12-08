import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import type { EventoDominio } from '../../../compartilhado/dominio/evento-dominio';
import type { NovoEventoPedido, TipoEventoPedido, DadosEventoPedido } from './evento-pedido';
import type { NivelPedido } from './nivel';
import { PedidosErros } from './pedidos.erros';
import {
  type AtivacaoWabaPedido,
  PedidoCanceladoEvento,
  PedidoCodigoRecebidoEvento,
  PedidoConcluidoEvento,
  PedidoEstornadoEvento,
  PedidoExpiradoEvento,
  PedidoNumeroObtidoEvento,
} from './pedidos.eventos';

export const STATUS_PEDIDO = [
  'CRIADO',
  'AGUARDANDO_CODIGO',
  'CODIGO_RECEBIDO',
  'CONCLUIDO',
  'CANCELADO',
  'EXPIRADO',
] as const;

export type StatusPedido = (typeof STATUS_PEDIDO)[number];

export const MOTIVOS_CANCELAMENTO_PEDIDO = ['CLIENTE', 'SEM_NUMERO_DISPONIVEL'] as const;

export type MotivoCancelamentoPedido = (typeof MOTIVOS_CANCELAMENTO_PEDIDO)[number];

/** `APP` (sessão) ou `API` (chave da API pública, spec 009). */
export type OrigemPedido = 'APP' | 'API';

/** "Em andamento" para o limite de 30 (ADR-001): sem código e não finalizado. */
export const STATUS_EM_ANDAMENTO: readonly StatusPedido[] = ['CRIADO', 'AGUARDANDO_CODIGO'];

export interface PropsPedido {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  chaveApiId: string | null;
  nivel: NivelPedido;
  status: StatusPedido;
  motivoCancelamento: MotivoCancelamentoPedido | null;
  /** Preço congelado na criação (ADR-011). */
  preco: Dinheiro;
  numeroTelefone: string | null;
  tentativaAtualId: string | null;
  /** 0 enquanto o pedido não tem número. */
  tentativaAtualOrdem: number;
  tentativasMaximas: number;
  janelaExpiraEm: Date;
  tentativaPrazoEm: Date | null;
  cancelavelApos: Date | null;
  suportaNovoSms: boolean;
  codigoRecebido: string | null;
  codigoRecebidoEm: Date | null;
  codigoApagadoEm: Date | null;
  novoSmsSolicitadoEm: Date | null;
  ativacaoWaba: AtivacaoWabaPedido | null;
  aceiteVendaConcluidaEm: Date;
  finalizadoEm: Date | null;
  estorno: Dinheiro | null;
  estornadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovoPedido {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  chaveApiId: string | null;
  nivel: NivelPedido;
  preco: Dinheiro;
  tentativasMaximas: number;
  janelaSegundos: number;
  ativacaoWaba: AtivacaoWabaPedido | null;
  agora: Date;
}

/** Número entregue pelo roteamento (005) para uma tentativa do pedido. */
export interface NumeroDaTentativa {
  tentativaId: string;
  numeroTelefone: string;
  ordem: number;
  cancelavelApos: Date;
  /** Calculado pela `CalculadoraPrazos` (RF13). */
  prazoTentativaEm: Date;
  suportaNovoSms: boolean;
}

export type ResultadoCodigo = 'PRIMEIRO' | 'NOVO' | 'IGNORADO';

/**
 * Pedido de número (spec 006): máquina de estados, prazos e regras de cancelamento e novo SMS.
 * Cada transição registra a etapa da linha do tempo e o evento de domínio; o caso de uso grava
 * e publica (`retirarRegistros`). O dinheiro acompanha a transição no caso de uso: criação
 * reserva, código captura, cancelamento e expiração liberam.
 */
export class Pedido {
  private props: PropsPedido;
  private linhaDoTempo: NovoEventoPedido[] = [];
  private eventos: EventoDominio[] = [];

  private constructor(props: PropsPedido) {
    this.props = { ...props };
  }

  /** RF03: pedido `CRIADO` com preço congelado, janela de 20 min e aceite da venda concluída. */
  static criar(novo: NovoPedido): Pedido {
    const pedido = new Pedido({
      id: novo.id,
      organizacaoId: novo.organizacaoId,
      usuarioId: novo.usuarioId,
      chaveApiId: novo.chaveApiId,
      nivel: novo.nivel,
      status: 'CRIADO',
      motivoCancelamento: null,
      preco: novo.preco,
      numeroTelefone: null,
      tentativaAtualId: null,
      tentativaAtualOrdem: 0,
      tentativasMaximas: novo.tentativasMaximas,
      janelaExpiraEm: new Date(novo.agora.getTime() + novo.janelaSegundos * 1000),
      tentativaPrazoEm: null,
      cancelavelApos: null,
      suportaNovoSms: false,
      codigoRecebido: null,
      codigoRecebidoEm: null,
      codigoApagadoEm: null,
      novoSmsSolicitadoEm: null,
      ativacaoWaba: novo.ativacaoWaba,
      aceiteVendaConcluidaEm: novo.agora,
      finalizadoEm: null,
      estorno: null,
      estornadoEm: null,
      criadoEm: novo.agora,
      atualizadoEm: novo.agora,
    });
    pedido.registrar('CRIADO', novo.agora);
    return pedido;
  }

  static reconstituir(props: PropsPedido): Pedido {
    return new Pedido(props);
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

  get status(): StatusPedido {
    return this.props.status;
  }

  get nivel(): NivelPedido {
    return this.props.nivel;
  }

  get preco(): Dinheiro {
    return this.props.preco;
  }

  get numeroTelefone(): string | null {
    return this.props.numeroTelefone;
  }

  get tentativaAtualId(): string | null {
    return this.props.tentativaAtualId;
  }

  get tentativaAtualOrdem(): number {
    return this.props.tentativaAtualOrdem;
  }

  get tentativasMaximas(): number {
    return this.props.tentativasMaximas;
  }

  get criadoEm(): Date {
    return this.props.criadoEm;
  }

  get janelaExpiraEm(): Date {
    return this.props.janelaExpiraEm;
  }

  get tentativaPrazoEm(): Date | null {
    return this.props.tentativaPrazoEm;
  }

  get ativacaoWaba(): AtivacaoWabaPedido | null {
    return this.props.ativacaoWaba;
  }

  get origem(): OrigemPedido {
    return this.props.chaveApiId === null ? 'APP' : 'API';
  }

  /** O valor foi capturado (código entregue): estorno possível (RF29). */
  get temCaptura(): boolean {
    return this.props.status === 'CODIGO_RECEBIDO' || this.props.status === 'CONCLUIDO';
  }

  /** Valor cobrado do pedido: o preço quando capturado, senão zero. */
  get valorCapturado(): Dinheiro {
    return this.temCaptura ? this.props.preco : Dinheiro.zero();
  }

  /** Soma dos estornos já feitos (spec 010, ADR-004: um ou vários). */
  get valorEstornado(): Dinheiro {
    return this.props.estorno ?? Dinheiro.zero();
  }

  /** Quanto ainda pode ser estornado: capturado menos os estornos. */
  get valorEstornavel(): Dinheiro {
    return this.valorCapturado.subtrair(this.valorEstornado);
  }

  paraProps(): PropsPedido {
    return { ...this.props };
  }

  /** `AGUARDANDO_CODIGO` e já passou o tempo mínimo do fornecedor (RF19). */
  podeCancelar(agora: Date): boolean {
    return (
      this.props.status === 'AGUARDANDO_CODIGO' &&
      this.props.cancelavelApos !== null &&
      agora.getTime() >= this.props.cancelavelApos.getTime()
    );
  }

  /** RF21 e DP-03: com código, janela aberta, fornecedor que suporta e sem pedido recente. */
  podeSolicitarNovoSms(agora: Date, intervaloSegundos: number): boolean {
    return this.motivoSemNovoSms(agora, intervaloSegundos) === null;
  }

  /** Segundos que faltam para a janela fechar (0 se já fechou). */
  janelaRestanteSegundos(agora: Date): number {
    return Math.max(0, Math.floor((this.props.janelaExpiraEm.getTime() - agora.getTime()) / 1000));
  }

  /** A janela já fechou. */
  janelaEncerrada(agora: Date): boolean {
    return agora.getTime() >= this.props.janelaExpiraEm.getTime();
  }

  /** Há tentativa sobrando para trocar de fornecedor (Silver e Gold, RF14). */
  get temTentativaSobrando(): boolean {
    return this.props.tentativaAtualOrdem < this.props.tentativasMaximas;
  }

  /**
   * RF09 e RF14: grava o número da tentativa. No pedido `CRIADO`, passa a `AGUARDANDO_CODIGO`;
   * no pedido aguardando, é a troca de fornecedor (só para uma ordem maior que a atual).
   */
  registrarNumero(numero: NumeroDaTentativa, agora: Date): void {
    const troca = this.props.status === 'AGUARDANDO_CODIGO';
    if (this.props.status !== 'CRIADO' && !troca) {
      throw new Error(`Número para pedido ${this.props.status}.`);
    }
    if (numero.ordem <= this.props.tentativaAtualOrdem) {
      throw new Error('A troca precisa de uma tentativa de ordem maior.');
    }
    this.props.status = 'AGUARDANDO_CODIGO';
    this.props.numeroTelefone = numero.numeroTelefone;
    this.props.tentativaAtualId = numero.tentativaId;
    this.props.tentativaAtualOrdem = numero.ordem;
    this.props.tentativaPrazoEm = numero.prazoTentativaEm;
    this.props.cancelavelApos = numero.cancelavelApos;
    this.props.suportaNovoSms = numero.suportaNovoSms;
    this.props.atualizadoEm = agora;
    const dados = { numeroTelefone: numero.numeroTelefone, ordemTentativa: numero.ordem };
    if (troca) {
      this.registrar('NOVO_NUMERO', agora, dados);
    } else {
      this.registrar('NUMERO_OBTIDO', agora, dados);
      this.registrar('AGUARDANDO_CODIGO', agora);
    }
    this.eventos.push(
      new PedidoNumeroObtidoEvento(
        this.props.id,
        this.props.organizacaoId,
        numero.numeroTelefone,
        numero.ordem,
        this.props.ativacaoWaba,
        agora,
      ),
    );
  }

  /** RF15: sem troca possível, a tentativa atual continua até o novo prazo. */
  estenderTentativa(prazo: Date, agora: Date): boolean {
    const atual = this.props.tentativaPrazoEm;
    if (this.props.status !== 'AGUARDANDO_CODIGO' || (atual !== null && atual >= prazo)) {
      return false;
    }
    this.props.tentativaPrazoEm = prazo;
    this.props.atualizadoEm = agora;
    return true;
  }

  /**
   * RF10 a RF12: o primeiro código da tentativa atual leva a `CODIGO_RECEBIDO` (o caso de uso
   * captura); um código diferente depois é novo SMS, sem cobrança; o resto é ignorado.
   */
  registrarCodigo(codigo: string, tentativaId: string, recebidoEm: Date): ResultadoCodigo {
    if (tentativaId !== this.props.tentativaAtualId) return 'IGNORADO';
    if (this.props.status === 'AGUARDANDO_CODIGO') {
      this.aplicarCodigo(codigo, recebidoEm);
      this.props.status = 'CODIGO_RECEBIDO';
      this.registrar('CODIGO_RECEBIDO', recebidoEm);
      this.eventos.push(
        new PedidoCodigoRecebidoEvento(this.props.id, this.props.organizacaoId, true, recebidoEm),
      );
      return 'PRIMEIRO';
    }
    if (this.props.status === 'CODIGO_RECEBIDO' && codigo !== this.props.codigoRecebido) {
      this.aplicarCodigo(codigo, recebidoEm);
      this.registrar('NOVO_CODIGO_RECEBIDO', recebidoEm);
      this.eventos.push(
        new PedidoCodigoRecebidoEvento(this.props.id, this.props.organizacaoId, false, recebidoEm),
      );
      return 'NOVO';
    }
    return 'IGNORADO';
  }

  /** RF20: só `AGUARDANDO_CODIGO` e depois do tempo mínimo do fornecedor. */
  garantirCancelavelPeloCliente(agora: Date): void {
    if (this.props.status !== 'AGUARDANDO_CODIGO') {
      throw PedidosErros.cancelamentoNaoPermitido(this.props.status);
    }
    const cancelavelApos = this.props.cancelavelApos;
    if (cancelavelApos !== null && agora.getTime() < cancelavelApos.getTime()) {
      throw PedidosErros.cancelamentoAntesDoTempo(cancelavelApos);
    }
  }

  /** RF08, RF15 e RF19: `CANCELADO` (o caso de uso libera a reserva). */
  cancelar(motivo: MotivoCancelamentoPedido, agora: Date): boolean {
    const permitido =
      this.props.status === 'AGUARDANDO_CODIGO' ||
      (this.props.status === 'CRIADO' && motivo === 'SEM_NUMERO_DISPONIVEL');
    if (!permitido) return false;
    this.finalizar('CANCELADO', agora);
    this.props.motivoCancelamento = motivo;
    this.registrar('CANCELADO', agora, { motivo });
    this.eventos.push(
      new PedidoCanceladoEvento(this.props.id, this.props.organizacaoId, motivo, agora),
    );
    return true;
  }

  /** RF16: janela acabou sem código (o caso de uso libera a reserva). */
  expirar(agora: Date): boolean {
    if (this.props.status !== 'AGUARDANDO_CODIGO') return false;
    this.finalizar('EXPIRADO', agora);
    this.registrar('EXPIRADO', agora);
    this.eventos.push(new PedidoExpiradoEvento(this.props.id, this.props.organizacaoId, agora));
    return true;
  }

  /** RF17 (ADR-006): a janela acabou com o código entregue. */
  concluir(agora: Date): boolean {
    if (this.props.status !== 'CODIGO_RECEBIDO') return false;
    this.finalizar('CONCLUIDO', agora);
    this.registrar('CONCLUIDO', agora);
    this.eventos.push(new PedidoConcluidoEvento(this.props.id, this.props.organizacaoId, agora));
    return true;
  }

  /** RF21: recusa com `PEDIDO_NOVO_SMS_INDISPONIVEL` e o motivo no log. */
  garantirNovoSms(agora: Date, intervaloSegundos: number): void {
    const motivo = this.motivoSemNovoSms(agora, intervaloSegundos);
    if (motivo !== null) throw PedidosErros.novoSmsIndisponivel(motivo);
  }

  /** RF21: registra o pedido de novo SMS (sem lançamento na carteira). */
  registrarNovoSms(agora: Date, intervaloSegundos: number): void {
    this.garantirNovoSms(agora, intervaloSegundos);
    this.props.novoSmsSolicitadoEm = agora;
    this.props.atualizadoEm = agora;
    this.registrar('NOVO_SMS_SOLICITADO', agora);
  }

  /**
   * RF29 (ADR-010) com a spec 010 (ADR-004): um ou vários estornos que somam no máximo o valor
   * capturado. Guarda o total estornado e o horário do último; o status não muda.
   */
  registrarEstorno(valor: Dinheiro, agora: Date): void {
    const estornavel = this.valorEstornavel;
    if (!this.temCaptura || !estornavel.ehPositivo()) {
      throw PedidosErros.estornoNaoPermitido(this.props.status);
    }
    if (!valor.ehPositivo() || valor.ehMaiorQue(estornavel)) {
      throw PedidosErros.estornoAcimaDoEstornavel(estornavel);
    }
    this.props.estorno = this.valorEstornado.somar(valor);
    this.props.estornadoEm = agora;
    this.props.atualizadoEm = agora;
    this.registrar('ESTORNADO', agora, { valorCentavos: valor.centavos.toString() });
    this.eventos.push(
      new PedidoEstornadoEvento(
        this.props.id,
        this.props.organizacaoId,
        valor.centavosComoNumero(),
        agora,
      ),
    );
  }

  /** RF30: apaga o código depois do prazo de retenção. */
  apagarCodigo(agora: Date): boolean {
    if (this.props.codigoRecebido === null) return false;
    this.props.codigoRecebido = null;
    this.props.codigoApagadoEm = agora;
    this.props.atualizadoEm = agora;
    return true;
  }

  /** Etapas da linha do tempo e eventos de domínio registrados desde a última retirada. */
  retirarRegistros(): { linhaDoTempo: NovoEventoPedido[]; eventos: EventoDominio[] } {
    const registros = { linhaDoTempo: this.linhaDoTempo, eventos: this.eventos };
    this.linhaDoTempo = [];
    this.eventos = [];
    return registros;
  }

  private motivoSemNovoSms(agora: Date, intervaloSegundos: number): string | null {
    if (this.props.status !== 'CODIGO_RECEBIDO') return 'ESTADO';
    if (this.janelaEncerrada(agora)) return 'JANELA_ENCERRADA';
    if (!this.props.suportaNovoSms) return 'NAO_SUPORTADO';
    const ultimo = this.props.novoSmsSolicitadoEm;
    if (ultimo !== null && agora.getTime() - ultimo.getTime() < intervaloSegundos * 1000) {
      return 'INTERVALO';
    }
    return null;
  }

  private aplicarCodigo(codigo: string, recebidoEm: Date): void {
    this.props.codigoRecebido = codigo;
    this.props.codigoRecebidoEm = recebidoEm;
    this.props.atualizadoEm = recebidoEm;
  }

  private finalizar(status: StatusPedido, agora: Date): void {
    this.props.status = status;
    this.props.finalizadoEm = agora;
    this.props.atualizadoEm = agora;
  }

  private registrar(tipo: TipoEventoPedido, ocorridoEm: Date, dados: DadosEventoPedido = {}): void {
    this.linhaDoTempo.push({ tipo, ocorridoEm, dados });
  }
}
