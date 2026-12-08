import { lookup as resolverDns, type LookupAddress, type LookupOptions } from 'node:dns';
import {
  request as requisicaoHttp,
  type ClientRequest,
  type IncomingMessage,
  type RequestOptions,
} from 'node:http';
import { request as requisicaoHttps } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { Inject, Injectable } from '@nestjs/common';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../../aplicacao/opcoes-integracoes';
import type {
  ClienteHttpWebhookPorta,
  EnvioWebhook,
} from '../../aplicacao/portas/cliente-http-webhook.porta';
import {
  VALIDADOR_DESTINO,
  type ValidadorDestinoPorta,
} from '../../aplicacao/portas/validador-destino.porta';
import type { ResultadoEnvioWebhook } from '../../dominio/entrega-webhook.entidade';

export const ERRO_DESTINO_NAO_PERMITIDO = 'destino não permitido';
export const ERRO_TEMPO_LIMITE = 'tempo limite excedido';

/** Recusa do `lookup`: nenhum endereço proibido chega a receber conexão (RF27). */
class DestinoNaoPermitido extends Error {
  override readonly name = 'DestinoNaoPermitido';
}

class TempoLimiteExcedido extends Error {
  override readonly name = 'TempoLimiteExcedido';
}

type RespostaLookup = (
  erro: NodeJS.ErrnoException | null,
  endereco: string | LookupAddress[],
  familia?: number,
) => void;

/** Sem colchetes do IPv6 literal (`[::1]` vira `::1`). */
const semColchetes = (host: string): string =>
  host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;

function motivoDoErro(erro: Error): string {
  if (erro instanceof DestinoNaoPermitido) return ERRO_DESTINO_NAO_PERMITIDO;
  if (erro instanceof TempoLimiteExcedido) return ERRO_TEMPO_LIMITE;
  const codigo = 'code' in erro && typeof erro.code === 'string' ? erro.code : erro.name;
  return `falha de conexão (${codigo})`;
}

/**
 * `POST` do webhook com `node:http`/`node:https` (RF21, RF22, RF27; ADR-006). Sem agente
 * compartilhado (`agent: false`), sem seguir redirecionamento e com tempo limite total. Fora de
 * `WEBHOOKS_PERMITIR_REDE_PRIVADA`, o `lookup` próprio resolve o DNS e recusa a conexão se
 * qualquer endereço for proibido; IP literal (que o Node conecta sem `lookup`) é conferido
 * antes. O corpo da resposta é descartado sem leitura e nunca vai para o resultado.
 */
@Injectable()
export class ClienteHttpWebhookNode implements ClienteHttpWebhookPorta {
  constructor(
    @Inject(VALIDADOR_DESTINO) private readonly validador: ValidadorDestinoPorta,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
  ) {}

  enviar(envio: EnvioWebhook): Promise<ResultadoEnvioWebhook> {
    const inicio = performance.now();
    const duracao = (): number => Math.round(performance.now() - inicio);
    const falha = (erro: string): ResultadoEnvioWebhook => ({
      statusHttp: null,
      duracaoMs: duracao(),
      erro,
    });

    const alvo = URL.canParse(envio.url) ? new URL(envio.url) : null;
    if (alvo === null || (alvo.protocol !== 'https:' && alvo.protocol !== 'http:')) {
      return Promise.resolve(falha('URL de destino inválida'));
    }
    const host = semColchetes(alvo.hostname);
    if (
      !this.opcoes.redePrivadaPermitida &&
      isIP(host) !== 0 &&
      this.validador.enderecoProibido(host)
    ) {
      return Promise.resolve(falha(ERRO_DESTINO_NAO_PERMITIDO));
    }

    return new Promise((resolver) => {
      let terminou = false;
      let requisicao: ClientRequest | undefined;
      const temporizador = setTimeout(() => {
        requisicao?.destroy(new TempoLimiteExcedido());
      }, envio.tempoLimiteMs);
      const terminar = (resultado: ResultadoEnvioWebhook): void => {
        if (terminou) return;
        terminou = true;
        clearTimeout(temporizador);
        resolver(resultado);
      };
      const opcoes: RequestOptions = {
        method: 'POST',
        agent: false,
        headers: { ...envio.cabecalhos, 'Content-Length': Buffer.byteLength(envio.corpo, 'utf8') },
        ...(this.opcoes.redePrivadaPermitida ? {} : { lookup: this.lookupSeguro() }),
      };
      const aoResponder = (resposta: IncomingMessage): void => {
        const statusHttp = resposta.statusCode ?? null;
        const sucesso = statusHttp !== null && statusHttp >= 200 && statusHttp <= 299;
        // Corpo da resposta descartado: só o status interessa (RF22).
        resposta.on('error', () => undefined);
        resposta.destroy();
        terminar({
          statusHttp,
          duracaoMs: duracao(),
          erro: sucesso ? null : `resposta HTTP ${String(statusHttp)}`,
        });
      };
      try {
        requisicao =
          alvo.protocol === 'https:'
            ? requisicaoHttps(alvo, opcoes, aoResponder)
            : requisicaoHttp(alvo, opcoes, aoResponder);
      } catch (erro) {
        // Cabeçalho inválido e afins: o Node recusa antes de conectar.
        terminar(falha(motivoDoErro(erro instanceof Error ? erro : new Error(String(erro)))));
        return;
      }
      requisicao.on('error', (erro) => {
        terminar(falha(motivoDoErro(erro)));
      });
      requisicao.end(envio.corpo, 'utf8');
    });
  }

  /** `lookup` que recusa se qualquer endereço resolvido for proibido (rebinding, RF27). */
  private lookupSeguro(): LookupFunction {
    return (hostname: string, opcoes: LookupOptions, responder: RespostaLookup): void => {
      resolverDns(hostname, { ...opcoes, all: true }, (erro, enderecos) => {
        if (erro !== null) {
          responder(erro, []);
          return;
        }
        if (
          enderecos.length === 0 ||
          enderecos.some((item) => this.validador.enderecoProibido(item.address))
        ) {
          responder(new DestinoNaoPermitido(ERRO_DESTINO_NAO_PERMITIDO), []);
          return;
        }
        if (opcoes.all === true) {
          responder(null, enderecos);
          return;
        }
        const [primeiro] = enderecos;
        responder(null, primeiro?.address ?? '', primeiro?.family);
      });
    };
  }
}
