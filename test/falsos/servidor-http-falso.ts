import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { RegistroChamadas } from '../../src/modulos/provedores/infraestrutura/http/cliente-http-provedor';

export interface RequisicaoRecebida {
  metodo: string;
  caminho: string;
  consulta: URLSearchParams;
  cabecalhos: IncomingMessage['headers'];
  corpo: string;
}

export interface RespostaFalsa {
  status?: number;
  /** Texto cru; objetos viram JSON. */
  corpo: unknown;
  /** Atraso antes de responder (para testar tempo limite). */
  atrasoMs?: number;
}

export type Rota = (requisicao: RequisicaoRecebida) => RespostaFalsa;

/**
 * Fornecedor falso em `127.0.0.1` numa porta livre: nunca chama provedor real. Cada teste
 * define `rota`; as requisições ficam em `recebidas`.
 */
export class ServidorHttpFalso {
  rota: Rota = () => ({ status: 404, corpo: 'sem rota' });
  readonly recebidas: RequisicaoRecebida[] = [];
  private readonly servidor: Server;
  private readonly pendentes = new Set<NodeJS.Timeout>();

  constructor() {
    this.servidor = createServer((req, res) => {
      const partes: Buffer[] = [];
      req.on('data', (parte: Buffer) => partes.push(parte));
      req.on('end', () => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const recebida: RequisicaoRecebida = {
          metodo: req.method ?? 'GET',
          caminho: url.pathname,
          consulta: url.searchParams,
          cabecalhos: req.headers,
          corpo: Buffer.concat(partes).toString('utf8'),
        };
        this.recebidas.push(recebida);
        const resposta = this.rota(recebida);
        const enviar = (): void => {
          const texto =
            typeof resposta.corpo === 'string' ? resposta.corpo : JSON.stringify(resposta.corpo);
          res.writeHead(resposta.status ?? 200, { 'content-type': 'text/plain' });
          res.end(texto);
        };
        if (resposta.atrasoMs === undefined) {
          enviar();
          return;
        }
        const temporizador = setTimeout(() => {
          this.pendentes.delete(temporizador);
          enviar();
        }, resposta.atrasoMs);
        this.pendentes.add(temporizador);
      });
    });
  }

  async iniciar(): Promise<string> {
    await new Promise<void>((resolver) => {
      this.servidor.listen(0, '127.0.0.1', resolver);
    });
    const { port } = this.servidor.address() as AddressInfo;
    return `http://127.0.0.1:${String(port)}`;
  }

  async parar(): Promise<void> {
    for (const temporizador of this.pendentes) clearTimeout(temporizador);
    this.servidor.closeAllConnections();
    await new Promise<void>((resolver, rejeitar) => {
      this.servidor.close((erro) => {
        if (erro === undefined) resolver();
        else rejeitar(erro);
      });
    });
  }
}

/** Logger em memória para conferir que nada sensível vai para o log. */
export class RegistroChamadasMemoria implements RegistroChamadas {
  readonly linhas: { nivel: 'info' | 'warn'; dados: Record<string, unknown>; mensagem: string }[] =
    [];

  info(dados: Record<string, unknown>, mensagem: string): void {
    this.linhas.push({ nivel: 'info', dados, mensagem });
  }

  warn(dados: Record<string, unknown>, mensagem: string): void {
    this.linhas.push({ nivel: 'warn', dados, mensagem });
  }

  texto(): string {
    return JSON.stringify(this.linhas);
  }
}
