import { randomUUIDv7 } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CABECALHO_ID_REQUISICAO = 'X-Request-Id';

/**
 * Id da requisição = código de rastreio do Problem Details (RF10). Aceita o cabeçalho
 * X-Request-Id só se for UUID (evita injetar texto no log); senão gera UUID v7.
 */
export function gerarIdRequisicao(req: IncomingMessage, res: ServerResponse): string {
  const recebido = req.headers['x-request-id'];
  const id =
    typeof recebido === 'string' && FORMATO_UUID.test(recebido) ? recebido : randomUUIDv7();
  res.setHeader(CABECALHO_ID_REQUISICAO, id);
  return id;
}
