import { IntegracoesErros } from './integracoes.erros';

export const URL_WEBHOOK_MAXIMO = 2048;

/**
 * Regras do ambiente para a URL (RF18). A classificação do IP (privado, reservado, loopback)
 * é da porta `ValidadorDestino` (infraestrutura, `node:net`): o domínio não importa `node:*`.
 */
export interface RegrasUrlWebhook {
  /** Produção: só `https:`. */
  exigirHttps: boolean;
  /** `WEBHOOKS_PERMITIR_REDE_PRIVADA` (proibido em produção): aceita localhost e IP privado. */
  redePrivadaPermitida: boolean;
  enderecoProibido(ip: string): boolean;
}

const IPV4_LITERAL = /^\d{1,3}(\.\d{1,3}){3}$/;

function semPontoFinal(host: string): string {
  return host.endsWith('.') ? host.slice(0, -1) : host;
}

/** IP literal do host da URL (já normalizado pelo WHATWG URL), ou `null` se for nome. */
function ipLiteral(hostname: string): string | null {
  if (hostname.startsWith('[') && hostname.endsWith(']')) return hostname.slice(1, -1);
  return IPV4_LITERAL.test(hostname) ? hostname : null;
}

function ehLocalhost(hostname: string): boolean {
  const host = semPontoFinal(hostname);
  return host === 'localhost' || host.endsWith('.localhost');
}

/**
 * URL de destino de um webhook (RF18): `https:` (ou `http:` fora de produção), sem usuário e
 * senha, sem `localhost` nem IP literal proibido, até 2048 caracteres. Guardada normalizada
 * (WHATWG URL). A conexão confere de novo cada endereço resolvido (RF27).
 */
export class UrlWebhook {
  private constructor(readonly valor: string) {}

  static criar(texto: string, regras: RegrasUrlWebhook): UrlWebhook {
    const recusar = (motivo: string): never => {
      throw IntegracoesErros.urlNaoPermitida(motivo);
    };
    const bruto = texto.trim();
    if (bruto.length > URL_WEBHOOK_MAXIMO) recusar('tamanho');
    if (!URL.canParse(bruto)) recusar('formato');
    const url = new URL(bruto);
    const protocolos = regras.exigirHttps ? ['https:'] : ['https:', 'http:'];
    if (!protocolos.includes(url.protocol)) recusar('protocolo');
    if (url.username !== '' || url.password !== '') recusar('credenciais');
    if (!regras.redePrivadaPermitida) {
      if (ehLocalhost(url.hostname)) recusar('localhost');
      const ip = ipLiteral(url.hostname);
      if (ip !== null && regras.enderecoProibido(ip)) recusar('endereco');
    }
    if (url.href.length > URL_WEBHOOK_MAXIMO) recusar('tamanho');
    return new UrlWebhook(url.href);
  }
}
