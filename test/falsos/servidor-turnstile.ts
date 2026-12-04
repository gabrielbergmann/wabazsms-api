import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Token que o Siteverify falso recusa (`success: false`). */
export const TURNSTILE_RECUSAR = 'recusar';
/** Token que o Siteverify falso nunca responde (simula Cloudflare fora do ar). */
export const TURNSTILE_PENDURAR = 'pendurar';

async function lerCorpo(req: IncomingMessage): Promise<URLSearchParams> {
  const partes: Buffer[] = [];
  for await (const parte of req) partes.push(Buffer.from(parte as Uint8Array));
  return new URLSearchParams(Buffer.concat(partes).toString());
}

/**
 * Siteverify falso do Cloudflare Turnstile (spec 002, Integrações externas), com `node:http`.
 * O token enviado decide a resposta: `recusar` devolve `success: false`, `pendurar` nunca
 * responde e qualquer outro valor é aprovado com `action` igual ao próprio token (então o
 * teste manda `cadastro`, `login` ou `redefinicao`, e um valor diferente simula ação errada).
 */
export class ServidorTurnstileFalso {
  private servidor: Server | null = null;
  readonly pedidos: URLSearchParams[] = [];
  url = '';

  async iniciar(): Promise<string> {
    const servidor = createServer((req, res) => {
      this.tratar(req, res).catch(() => {
        res.writeHead(500).end();
      });
    });
    this.servidor = servidor;
    await new Promise<void>((resolver) => servidor.listen(0, '127.0.0.1', resolver));
    const { port } = servidor.address() as AddressInfo;
    this.url = `http://127.0.0.1:${String(port)}/siteverify`;
    return this.url;
  }

  async encerrar(): Promise<void> {
    const servidor = this.servidor;
    if (servidor === null) return;
    servidor.closeAllConnections();
    await new Promise<void>((resolver) =>
      servidor.close(() => {
        resolver();
      }),
    );
    this.servidor = null;
  }

  private async tratar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const corpo = await lerCorpo(req);
    this.pedidos.push(corpo);
    const token = corpo.get('response') ?? '';
    if (token === TURNSTILE_PENDURAR) return;
    const resposta =
      token === TURNSTILE_RECUSAR
        ? { success: false, 'error-codes': ['invalid-input-response'] }
        : { success: true, action: token, hostname: 'localhost' };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(resposta));
  }
}
