import type { EventoDominio } from '../dominio/evento-dominio';

export const PUBLICADOR_EVENTOS = Symbol('PUBLICADOR_EVENTOS');

/**
 * Publica eventos de domínio para ouvintes do mesmo processo. Dentro de transação, a entrega
 * acontece só depois do commit. Efeito que não pode se perder (e-mail, webhook) deve virar job
 * no BullMQ dentro do ouvinte.
 */
export interface PublicadorEventos {
  publicar(...eventos: EventoDominio[]): void;
}
