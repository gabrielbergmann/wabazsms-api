import { EventoDominio } from '../../../compartilhado/dominio/evento-dominio';

/** Recarga confirmada e creditada (RF24; consumido pela spec 009). Valores em centavos. */
export class RecargaConfirmadaEvento extends EventoDominio {
  static readonly NOME = 'carteira.recarga_confirmada';
  readonly nome = RecargaConfirmadaEvento.NOME;

  constructor(
    readonly recargaId: string,
    readonly organizacaoId: string,
    readonly usuarioId: string,
    readonly valorCentavos: bigint,
    readonly saldoDisponivelCentavos: bigint,
    confirmadaEm: Date,
  ) {
    super(confirmadaEm);
  }

  get confirmadaEm(): Date {
    return this.ocorridoEm;
  }
}
