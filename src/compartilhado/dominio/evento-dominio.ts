/**
 * Fato de negócio registrado pelo domínio e publicado pela porta PublicadorEventos
 * depois do commit. O `nome` identifica o evento para os ouvintes (ex.: 'pedidos.codigo-recebido').
 */
export abstract class EventoDominio {
  abstract readonly nome: string;

  constructor(readonly ocorridoEm: Date) {}
}
