import type { Request } from 'express';

const TAMANHO_MAXIMO_AGENTE = 512;

/** `User-Agent` cortado, para guardar na sessão sem crescer sem limite. */
export function agenteUsuarioDe(req: Request): string {
  return (req.get('user-agent') ?? '').slice(0, TAMANHO_MAXIMO_AGENTE);
}

/** IP da requisição como o Express calcula (respeita `trust proxy`). */
export function ipDe(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? '';
}
