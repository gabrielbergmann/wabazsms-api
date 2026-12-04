import { EventoDominio } from '../../../compartilhado/dominio/evento-dominio';

/**
 * Código novo registrado numa tentativa (consumido pela spec 006). Não leva o código: quem
 * precisa lê pela `ConsultarTentativaCasoDeUso`.
 */
export class CodigoRecebidoEvento extends EventoDominio {
  static readonly NOME = 'provedores.codigo_recebido';
  readonly nome = CodigoRecebidoEvento.NOME;

  constructor(
    readonly tentativaId: string,
    readonly pedidoId: string,
    readonly organizacaoId: string,
    readonly primeiroCodigo: boolean,
    recebidoEm: Date,
  ) {
    super(recebidoEm);
  }

  get recebidoEm(): Date {
    return this.ocorridoEm;
  }
}

/** O fornecedor encerrou a tentativa sem código (RF19). */
export class TentativaEncerradaEvento extends EventoDominio {
  static readonly NOME = 'provedores.tentativa_encerrada';
  readonly nome = TentativaEncerradaEvento.NOME;
  readonly motivo = 'PROVEDOR' as const;

  constructor(
    readonly tentativaId: string,
    readonly pedidoId: string,
    readonly organizacaoId: string,
    ocorridoEm: Date,
  ) {
    super(ocorridoEm);
  }
}
