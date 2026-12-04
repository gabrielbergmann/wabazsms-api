import { randomUUID } from 'node:crypto';
import type { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import type {
  AcaoTurnstile,
  VerificadorRoboPorta,
} from '../../aplicacao/portas/verificador-robo.porta';

export interface OpcoesTurnstile {
  secret: string;
  siteverifyUrl: string;
  verificarHostname: boolean;
  hostnamesPermitidos: readonly string[];
  /** Tempo limite de cada chamada; padrão 5 s. */
  tempoLimiteMs?: number;
}

const TENTATIVAS = 3;
const TEMPO_LIMITE_PADRAO_MS = 5000;
const TAMANHO_MAXIMO_TOKEN = 2048;

const respostaEsquema = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
  metadata: z.object({ result_with_testing_key: z.boolean().optional() }).optional(),
});

type RespostaSiteverify = z.infer<typeof respostaEsquema>;

type Busca = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Cloudflare Turnstile pelo Siteverify (guia `cloudflare-turnstile.md`), com falha fechada:
 * até 3 tentativas só para `internal-error` e falha de rede, com o mesmo `idempotency_key`.
 */
export class VerificadorRoboTurnstile implements VerificadorRoboPorta {
  constructor(
    private readonly opcoes: OpcoesTurnstile,
    private readonly logger: Pick<PinoLogger, 'warn'>,
    private readonly buscar: Busca = (url, init) => fetch(url, init),
  ) {}

  async verificar(entrada: {
    token: string;
    ip: string;
    acaoEsperada: AcaoTurnstile;
  }): Promise<boolean> {
    if (entrada.token === '' || entrada.token.length > TAMANHO_MAXIMO_TOKEN) return false;
    const resposta = await this.consultar(entrada.token, entrada.ip);
    if (resposta === null) return false;
    if (!resposta.success) {
      this.logger.warn({ erros: resposta['error-codes'] ?? [] }, 'turnstile_recusado');
      return false;
    }
    // As secret keys de teste não devolvem `action` (ADR da spec 002).
    const chaveDeTeste = resposta.metadata?.result_with_testing_key === true;
    if (!chaveDeTeste && resposta.action !== entrada.acaoEsperada) {
      this.logger.warn({ acao: resposta.action }, 'turnstile_acao_inesperada');
      return false;
    }
    if (this.opcoes.verificarHostname) {
      const hostname = resposta.hostname?.toLowerCase();
      if (hostname === undefined || !this.opcoes.hostnamesPermitidos.includes(hostname)) {
        this.logger.warn({ hostname }, 'turnstile_hostname_nao_permitido');
        return false;
      }
    }
    return true;
  }

  private async consultar(token: string, ip: string): Promise<RespostaSiteverify | null> {
    const corpo = new URLSearchParams({
      secret: this.opcoes.secret,
      response: token,
      remoteip: ip,
      idempotency_key: randomUUID(),
    });
    for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa += 1) {
      const resposta = await this.chamar(corpo);
      const repetir =
        resposta === null || (resposta['error-codes'] ?? []).includes('internal-error');
      if (!repetir || tentativa === TENTATIVAS) return resposta;
    }
    return null;
  }

  private async chamar(corpo: URLSearchParams): Promise<RespostaSiteverify | null> {
    try {
      const resposta = await this.buscar(this.opcoes.siteverifyUrl, {
        method: 'POST',
        body: corpo,
        signal: AbortSignal.timeout(this.opcoes.tempoLimiteMs ?? TEMPO_LIMITE_PADRAO_MS),
      });
      const lido = respostaEsquema.safeParse(await resposta.json());
      if (lido.success) return lido.data;
      this.logger.warn({ status: resposta.status }, 'turnstile_resposta_invalida');
      return null;
    } catch (erro) {
      this.logger.warn(
        { erro: erro instanceof Error ? erro.name : 'desconhecido' },
        'turnstile_indisponivel',
      );
      return null;
    }
  }
}
