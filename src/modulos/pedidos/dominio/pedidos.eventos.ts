import { EventoDominio } from '../../../compartilhado/dominio/evento-dominio';

/**
 * Eventos de domínio do pedido (spec 006), publicados depois do commit e consumidos pela 007
 * e pela 009. Nenhum leva o código recebido nem dado de fornecedor (RNF05, RNF06).
 */

export interface AtivacaoWabaPedido {
  wabaId: string;
  nomeExibicao: string;
}

/** Número obtido (repetido a cada número novo, na troca de fornecedor). */
export class PedidoNumeroObtidoEvento extends EventoDominio {
  static readonly NOME = 'pedido.numero_obtido';
  readonly nome = PedidoNumeroObtidoEvento.NOME;

  constructor(
    readonly pedidoId: string,
    readonly organizacaoId: string,
    readonly numeroTelefone: string,
    readonly ordemTentativa: number,
    readonly ativacaoWaba: AtivacaoWabaPedido | null,
    ocorridoEm: Date,
  ) {
    super(ocorridoEm);
  }
}

/** Código recebido; `primeiroCodigo` falso num novo SMS. Quem precisa do código lê o pedido. */
export class PedidoCodigoRecebidoEvento extends EventoDominio {
  static readonly NOME = 'pedido.codigo_recebido';
  readonly nome = PedidoCodigoRecebidoEvento.NOME;

  constructor(
    readonly pedidoId: string,
    readonly organizacaoId: string,
    readonly primeiroCodigo: boolean,
    ocorridoEm: Date,
  ) {
    super(ocorridoEm);
  }
}

export class PedidoCanceladoEvento extends EventoDominio {
  static readonly NOME = 'pedido.cancelado';
  readonly nome = PedidoCanceladoEvento.NOME;

  constructor(
    readonly pedidoId: string,
    readonly organizacaoId: string,
    readonly motivo: 'CLIENTE' | 'SEM_NUMERO_DISPONIVEL',
    ocorridoEm: Date,
  ) {
    super(ocorridoEm);
  }
}

export class PedidoExpiradoEvento extends EventoDominio {
  static readonly NOME = 'pedido.expirado';
  readonly nome = PedidoExpiradoEvento.NOME;

  constructor(
    readonly pedidoId: string,
    readonly organizacaoId: string,
    ocorridoEm: Date,
  ) {
    super(ocorridoEm);
  }
}

export class PedidoConcluidoEvento extends EventoDominio {
  static readonly NOME = 'pedido.concluido';
  readonly nome = PedidoConcluidoEvento.NOME;

  constructor(
    readonly pedidoId: string,
    readonly organizacaoId: string,
    ocorridoEm: Date,
  ) {
    super(ocorridoEm);
  }
}

export class PedidoEstornadoEvento extends EventoDominio {
  static readonly NOME = 'pedido.estornado';
  readonly nome = PedidoEstornadoEvento.NOME;

  constructor(
    readonly pedidoId: string,
    readonly organizacaoId: string,
    readonly valorCentavos: number,
    ocorridoEm: Date,
  ) {
    super(ocorridoEm);
  }
}
