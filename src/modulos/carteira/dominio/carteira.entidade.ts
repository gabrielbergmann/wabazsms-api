import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { CarteiraErros, ErroInvarianteCarteira } from './carteira.erros';
import {
  type AutorLancamento,
  efeitosDoTipo,
  Lancamento,
  type TipoLancamento,
} from './lancamento.entidade';
import type { ReferenciaLancamento } from './referencia-lancamento';
import { situacaoDaReserva } from './situacao-reserva';

export const MOTIVO_MINIMO = 5;
export const MOTIVO_MAXIMO = 500;

export interface PropsCarteira {
  id: string;
  organizacaoId: string;
  /** Saldos e sequência do último lançamento (ADR-001 da spec 004); zero sem lançamento. */
  saldoDisponivel: Dinheiro;
  saldoReservado: Dinheiro;
  sequencia: bigint;
}

/** Dados de quem movimenta e do momento; o id vem da porta `GeradorId` (UUID v7). */
export interface ContextoMovimento {
  autor: AutorLancamento;
  agora: Date;
  gerarId: () => string;
}

/**
 * `lancamentos`: o que a operação devolve (os novos ou, na repetição, os já gravados);
 * `novos`: o que precisa ser inserido no livro-caixa.
 */
export interface ResultadoMovimento {
  lancamentos: Lancamento[];
  novos: Lancamento[];
}

interface NovoLancamento {
  tipo: TipoLancamento;
  valor: Dinheiro;
  referencia: ReferenciaLancamento;
  descricao: string;
  motivo?: string;
  ajusteNegativo?: boolean;
}

/** Motivo de estorno e ajuste: 5 a 500 caracteres (RF10, RF11). */
export function validarMotivo(motivo: string): string {
  const limpo = motivo.trim();
  if (limpo.length < MOTIVO_MINIMO || limpo.length > MOTIVO_MAXIMO) {
    throw CarteiraErros.motivoInvalido();
  }
  return limpo;
}

function exigirPositivo(valor: Dinheiro): void {
  if (!valor.ehPositivo()) throw CarteiraErros.valorInvalido();
}

function repeticao(lancamentos: Lancamento[]): ResultadoMovimento {
  return { lancamentos, novos: [] };
}

/**
 * Carteira pré-paga de uma organização (RF-CAR-01). Guarda só os saldos e a sequência do
 * último lançamento lido com a carteira bloqueada; cada operação devolve os lançamentos a
 * inserir, com os saldos acumulados, e recusa o que deixaria algum saldo negativo (RF02).
 * `daReferencia` são os lançamentos já gravados da mesma referência (ADR-003).
 */
export class Carteira {
  private props: PropsCarteira;

  private constructor(props: PropsCarteira) {
    this.props = { ...props };
  }

  static reconstituir(props: PropsCarteira): Carteira {
    return new Carteira(props);
  }

  get id(): string {
    return this.props.id;
  }

  get organizacaoId(): string {
    return this.props.organizacaoId;
  }

  get saldoDisponivel(): Dinheiro {
    return this.props.saldoDisponivel;
  }

  get saldoReservado(): Dinheiro {
    return this.props.saldoReservado;
  }

  get sequencia(): bigint {
    return this.props.sequencia;
  }

  creditar(
    entrada: { valor: Dinheiro; referencia: ReferenciaLancamento; descricao: string },
    daReferencia: readonly Lancamento[],
    contexto: ContextoMovimento,
  ): ResultadoMovimento {
    exigirPositivo(entrada.valor);
    this.exigirDaCarteira(daReferencia);
    const credito = daReferencia.find((lancamento) => lancamento.tipo === 'CREDITO');
    if (credito !== undefined) return repeticao([credito]);
    return this.novos(contexto, { tipo: 'CREDITO', ...entrada });
  }

  /** RF05: disponível −, reservado +; mesma referência e valor devolve a reserva existente. */
  reservar(
    entrada: { valor: Dinheiro; referencia: ReferenciaLancamento; descricao: string },
    daReferencia: readonly Lancamento[],
    contexto: ContextoMovimento,
  ): ResultadoMovimento {
    exigirPositivo(entrada.valor);
    this.exigirDaCarteira(daReferencia);
    const reserva = daReferencia.find((lancamento) => lancamento.tipo === 'RESERVA');
    if (reserva !== undefined) {
      if (!reserva.valor.ehIgualA(entrada.valor)) throw CarteiraErros.referenciaEmUso();
      return repeticao([reserva]);
    }
    this.exigirDisponivel(entrada.valor);
    return this.novos(contexto, { tipo: 'RESERVA', ...entrada });
  }

  /** RF06 e RF08: captura o valor integral da reserva aberta. */
  capturar(
    entrada: { referencia: ReferenciaLancamento; descricao: string },
    daReferencia: readonly Lancamento[],
    contexto: ContextoMovimento,
  ): ResultadoMovimento {
    this.exigirDaCarteira(daReferencia);
    const situacao = situacaoDaReserva(daReferencia);
    switch (situacao.estado) {
      case 'INEXISTENTE':
        throw CarteiraErros.reservaInexistente();
      case 'LIBERADA':
        throw CarteiraErros.reservaJaLiberada();
      case 'CAPTURADA':
        return repeticao([situacao.captura]);
      case 'ABERTA':
        return this.novos(contexto, {
          tipo: 'CAPTURA',
          valor: situacao.reserva.valor,
          ...entrada,
        });
    }
  }

  /** RF07 e RF08: devolve ao disponível o valor integral da reserva aberta. */
  liberar(
    entrada: { referencia: ReferenciaLancamento; descricao: string },
    daReferencia: readonly Lancamento[],
    contexto: ContextoMovimento,
  ): ResultadoMovimento {
    this.exigirDaCarteira(daReferencia);
    const situacao = situacaoDaReserva(daReferencia);
    switch (situacao.estado) {
      case 'INEXISTENTE':
        throw CarteiraErros.reservaInexistente();
      case 'CAPTURADA':
        throw CarteiraErros.reservaJaCapturada();
      case 'LIBERADA':
        return repeticao([situacao.liberacao]);
      case 'ABERTA':
        return this.novos(contexto, {
          tipo: 'LIBERACAO',
          valor: situacao.reserva.valor,
          ...entrada,
        });
    }
  }

  /** RF09 (ADR-004): RESERVA e CAPTURA do mesmo valor e referência, juntas. */
  cobrarDireto(
    entrada: { valor: Dinheiro; referencia: ReferenciaLancamento; descricao: string },
    daReferencia: readonly Lancamento[],
    contexto: ContextoMovimento,
  ): ResultadoMovimento {
    exigirPositivo(entrada.valor);
    this.exigirDaCarteira(daReferencia);
    const situacao = situacaoDaReserva(daReferencia);
    if (situacao.estado === 'CAPTURADA' && situacao.reserva.valor.ehIgualA(entrada.valor)) {
      return repeticao([situacao.reserva, situacao.captura]);
    }
    if (situacao.estado !== 'INEXISTENTE') throw CarteiraErros.referenciaEmUso();
    this.exigirDisponivel(entrada.valor);
    return this.novos(contexto, { tipo: 'RESERVA', ...entrada }, { tipo: 'CAPTURA', ...entrada });
  }

  /**
   * RF10 (ADR-006) com a spec 010 (ADR-004): um ou vários estornos por referência, que somam no
   * máximo o valor capturado. Sem valor, estorna tudo o que ainda resta.
   */
  estornar(
    entrada: { referencia: ReferenciaLancamento; valor?: Dinheiro; motivo: string },
    daReferencia: readonly Lancamento[],
    contexto: ContextoMovimento,
  ): ResultadoMovimento {
    const motivo = validarMotivo(entrada.motivo);
    this.exigirDaCarteira(daReferencia);
    const situacao = situacaoDaReserva(daReferencia);
    if (situacao.estado !== 'CAPTURADA') throw CarteiraErros.reservaInexistente();
    const estornado = daReferencia
      .filter((lancamento) => lancamento.tipo === 'ESTORNO')
      .reduce((soma, lancamento) => soma.somar(lancamento.valor), Dinheiro.zero());
    const restante = situacao.captura.valor.subtrair(estornado);
    const valor = entrada.valor ?? restante;
    exigirPositivo(valor);
    if (valor.ehMaiorQue(restante)) throw CarteiraErros.estornoAcimaDoCapturado(restante);
    return this.novos(contexto, {
      tipo: 'ESTORNO',
      valor,
      referencia: entrada.referencia,
      descricao: `Estorno: ${motivo}`,
      motivo,
    });
  }

  /**
   * RF11 (ADR-005): ajuste com sinal, que não pode deixar o disponível negativo. A referência
   * `AJUSTE` é o id do próprio ajuste: repetir a mesma referência devolve o ajuste gravado.
   */
  ajustar(
    entrada: { valor: Dinheiro; referencia: ReferenciaLancamento; motivo: string },
    daReferencia: readonly Lancamento[],
    contexto: ContextoMovimento,
  ): ResultadoMovimento {
    if (entrada.valor.ehZero()) throw CarteiraErros.valorInvalido();
    const motivo = validarMotivo(entrada.motivo);
    this.exigirDaCarteira(daReferencia);
    const existente = daReferencia.find((lancamento) => lancamento.tipo === 'AJUSTE');
    if (existente !== undefined) return repeticao([existente]);
    const negativo = entrada.valor.ehNegativo();
    const valor = negativo ? entrada.valor.negar() : entrada.valor;
    if (negativo && this.props.saldoDisponivel.ehMenorQue(valor)) {
      throw CarteiraErros.ajusteSaldoNegativo(this.props.saldoDisponivel);
    }
    return this.novos(contexto, {
      tipo: 'AJUSTE',
      valor,
      referencia: entrada.referencia,
      descricao: `Ajuste manual: ${motivo}`,
      motivo,
      ajusteNegativo: negativo,
    });
  }

  private exigirDisponivel(valor: Dinheiro): void {
    if (this.props.saldoDisponivel.ehMenorQue(valor)) {
      throw CarteiraErros.saldoInsuficiente(valor.subtrair(this.props.saldoDisponivel));
    }
  }

  /** A referência já usada por outra organização nunca vira lançamento desta carteira. */
  private exigirDaCarteira(daReferencia: readonly Lancamento[]): void {
    if (daReferencia.some((lancamento) => lancamento.carteiraId !== this.props.id)) {
      throw CarteiraErros.referenciaEmUso();
    }
  }

  private novos(contexto: ContextoMovimento, ...dados: NovoLancamento[]): ResultadoMovimento {
    const novos = dados.map((dado) => this.lancar(contexto, dado));
    return { lancamentos: novos, novos };
  }

  private lancar(contexto: ContextoMovimento, dado: NovoLancamento): Lancamento {
    const efeitos = efeitosDoTipo(dado.tipo, dado.valor, dado.ajusteNegativo);
    const disponivel = this.props.saldoDisponivel.somar(efeitos.disponivel);
    const reservado = this.props.saldoReservado.somar(efeitos.reservado);
    if (disponivel.ehNegativo() || reservado.ehNegativo()) {
      throw new ErroInvarianteCarteira(`saldo negativo ao lancar ${dado.tipo}`);
    }
    const sequencia = this.props.sequencia + 1n;
    this.props = {
      ...this.props,
      saldoDisponivel: disponivel,
      saldoReservado: reservado,
      sequencia,
    };
    return Lancamento.reconstituir({
      id: contexto.gerarId(),
      carteiraId: this.props.id,
      organizacaoId: this.props.organizacaoId,
      sequencia,
      tipo: dado.tipo,
      valor: dado.valor,
      efeitoDisponivel: efeitos.disponivel,
      efeitoReservado: efeitos.reservado,
      saldoDisponivelApos: disponivel,
      saldoReservadoApos: reservado,
      referencia: dado.referencia,
      descricao: dado.descricao,
      motivo: dado.motivo ?? null,
      autor: contexto.autor,
      criadoEm: contexto.agora,
    });
  }
}

/** Carteira ainda sem lançamento: saldos zero (ADR-002 da spec 004). */
export function carteiraVazia(id: string, organizacaoId: string): Carteira {
  return Carteira.reconstituir({
    id,
    organizacaoId,
    saldoDisponivel: Dinheiro.zero(),
    saldoReservado: Dinheiro.zero(),
    sequencia: 0n,
  });
}
