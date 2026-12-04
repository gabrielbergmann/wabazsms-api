import { get, type ClientRequest, type IncomingMessage } from 'node:http';

export interface EventoSse {
  id?: string;
  tipo: string;
  dados: Record<string, unknown>;
}

const INTERVALO_MS = 25;

/** Cliente SSE mínimo de teste: guarda os eventos e sabe se o servidor fechou o fluxo. */
export class ClienteSse {
  readonly eventos: EventoSse[] = [];
  status = 0;
  fechado = false;
  private requisicao: ClientRequest | null = null;
  private resto = '';

  /** Abre `GET` com o cookie de sessão; resolve quando chegam os cabeçalhos. */
  abrir(url: string, cookie: string): Promise<void> {
    return new Promise((resolver, rejeitar) => {
      this.requisicao = get(url, { headers: { Cookie: cookie, Accept: 'text/event-stream' } });
      this.requisicao.on('response', (resposta: IncomingMessage) => {
        this.status = resposta.statusCode ?? 0;
        resposta.setEncoding('utf8');
        resposta.on('data', (pedaco: string) => {
          this.receber(pedaco);
        });
        resposta.on('end', () => {
          this.fechado = true;
        });
        resolver();
      });
      this.requisicao.on('error', (erro) => {
        this.fechado = true;
        rejeitar(erro);
      });
    });
  }

  private receber(pedaco: string): void {
    this.resto += pedaco;
    const blocos = this.resto.split('\n\n');
    this.resto = blocos.pop() ?? '';
    for (const bloco of blocos) {
      const evento: EventoSse = { tipo: 'message', dados: {} };
      for (const linha of bloco.split('\n')) {
        const separador = linha.indexOf(':');
        if (separador <= 0) continue;
        const campo = linha.slice(0, separador);
        const valor = linha.slice(separador + 1).trimStart();
        if (campo === 'id') evento.id = valor;
        if (campo === 'event') evento.tipo = valor;
        if (campo === 'data') evento.dados = JSON.parse(valor) as Record<string, unknown>;
      }
      this.eventos.push(evento);
    }
  }

  tipos(): string[] {
    return this.eventos.map((evento) => evento.tipo);
  }

  /** Espera até a condição valer (ou falha no tempo limite). */
  async esperar(condicao: () => boolean, tempoLimiteMs = 10000): Promise<void> {
    const limite = Date.now() + tempoLimiteMs;
    while (Date.now() < limite) {
      if (condicao()) return;
      await new Promise((resolver) => setTimeout(resolver, INTERVALO_MS));
    }
    throw new Error(`condição do SSE não atingida; eventos: ${this.tipos().join(', ')}`);
  }

  fechar(): void {
    this.requisicao?.destroy();
  }
}
