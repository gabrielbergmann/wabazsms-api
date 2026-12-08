import { createHmac } from 'node:crypto';
import { z } from 'zod';
import type {
  BmGraph,
  MetaGraphPorta,
  NumeroGraph,
  WabaGraph,
} from '../../aplicacao/portas/meta-graph.porta';
import { FalhaMeta } from '../../dominio/falha-meta';

/** Recorte do logger (o `PinoLogger` atende). */
export interface RegistroMetaGraph {
  info(dados: Record<string, unknown>, mensagem: string): void;
  warn(dados: Record<string, unknown>, mensagem: string): void;
}

export interface OpcoesMetaGraph {
  /** `https://graph.facebook.com` (ou o servidor falso dos testes). */
  urlBase: string;
  versao: string;
  /** `null` com a integração desativada: nenhuma chamada é feita (os casos de uso barram antes). */
  appId: string | null;
  appSecret: string | null;
  timeoutMs: number;
}

const CAMPOS_BM = 'id,name,whatsapp_business_manager_messaging_limit';
const CAMPOS_WABA = 'id,name,health_status,whatsapp_business_manager_messaging_limit';
const CAMPOS_NUMERO = [
  'id',
  'verified_name',
  'display_phone_number',
  'quality_rating',
  'name_status',
  'new_name_status',
  'code_verification_status',
  'status',
  'platform_type',
  'throughput',
  'health_status',
  'whatsapp_business_manager_messaging_limit',
].join(',');

/** Campo de texto que a documentação não fixa o formato: outro tipo é lido como nulo. */
const textoLivre = z.unknown().transform((valor) => (typeof valor === 'string' ? valor : null));

/** `health_status.can_send_message` (guia, "Campos de status que exibimos"). */
const saude = z
  .unknown()
  .transform((valor) =>
    typeof valor === 'object' &&
    valor !== null &&
    'can_send_message' in valor &&
    typeof valor.can_send_message === 'string'
      ? valor.can_send_message
      : null,
  );

/** `throughput.level` na referência do número; texto puro também é aceito. */
const vazao = z.unknown().transform((valor) => {
  if (typeof valor === 'string') return valor;
  return typeof valor === 'object' &&
    valor !== null &&
    'level' in valor &&
    typeof valor.level === 'string'
    ? valor.level
    : null;
});

const respostaToken = z.object({ access_token: z.string().min(1) });
const respostaBm = z.object({
  id: z.string().min(1),
  name: textoLivre.optional(),
  whatsapp_business_manager_messaging_limit: textoLivre.optional(),
});
const respostaWaba = respostaBm.extend({ health_status: saude.optional() });
const respostaNumero = z.object({
  id: z.string().min(1),
  display_phone_number: z.string().min(1),
  verified_name: textoLivre.optional(),
  name_status: textoLivre.optional(),
  code_verification_status: textoLivre.optional(),
  status: textoLivre.optional(),
  quality_rating: textoLivre.optional(),
  platform_type: textoLivre.optional(),
  throughput: vazao.optional(),
  health_status: saude.optional(),
  whatsapp_business_manager_messaging_limit: textoLivre.optional(),
});
const respostaNumeros = z.object({ data: z.array(respostaNumero) });
const respostaNumeroCriado = z.object({ id: z.string().min(1) });
const respostaSucesso = z.object({ success: z.literal(true) });

/** Código numérico do erro; outro formato vira nulo sem descartar o outro campo. */
const codigoErro = z
  .unknown()
  .optional()
  .transform((valor) => (typeof valor === 'number' && Number.isInteger(valor) ? valor : null));
const envelopeErro = z.object({
  error: z.object({ code: codigoErro, error_subcode: codigoErro }),
});

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

function nomeDoErro(erro: unknown): string {
  if (typeof erro !== 'object' || erro === null || !('name' in erro)) return 'desconhecido';
  return typeof erro.name === 'string' ? erro.name : 'desconhecido';
}

interface Requisicao<T> {
  operacao: string;
  metodo: 'GET' | 'POST' | 'DELETE';
  caminho: string;
  /** Token do negócio: vai no `Authorization` e gera o `appsecret_proof`. */
  token?: string;
  consulta?: Record<string, string>;
  corpo?: Record<string, unknown>;
  esquema: z.ZodType<T>;
}

/**
 * Graph API da Meta com `fetch` nativo (spec 007, ADR-008; guia `meta-whatsapp.md`). Toda
 * chamada com token leva `appsecret_proof` (HMAC-SHA256 do token com o app secret). O log
 * traz só operação, status, duração e o código da Meta: nunca URL, token, PIN, código SMS
 * nem o texto do erro (RF06). Nenhum teste chama a Meta: os testes usam servidor falso.
 */
export class MetaGraphAdaptador implements MetaGraphPorta {
  constructor(
    private readonly opcoes: OpcoesMetaGraph,
    private readonly registro: RegistroMetaGraph,
  ) {}

  async trocarCodigoPorToken(codigo: string): Promise<string> {
    const { appId, appSecret } = this.credenciais();
    const lida = await this.requisitar({
      operacao: 'trocarCodigoPorToken',
      metodo: 'GET',
      caminho: 'oauth/access_token',
      consulta: { client_id: appId, client_secret: appSecret, code: codigo },
      esquema: respostaToken,
    });
    return lida.access_token;
  }

  async lerBm(token: string, metaBmId: string): Promise<BmGraph> {
    const lida = await this.requisitar({
      operacao: 'lerBm',
      metodo: 'GET',
      caminho: encodeURIComponent(metaBmId),
      token,
      consulta: { fields: CAMPOS_BM },
      esquema: respostaBm,
    });
    return {
      id: lida.id,
      nome: lida.name ?? null,
      limiteMensagens: lida.whatsapp_business_manager_messaging_limit ?? null,
    };
  }

  async lerWaba(token: string, metaWabaId: string): Promise<WabaGraph> {
    const lida = await this.requisitar({
      operacao: 'lerWaba',
      metodo: 'GET',
      caminho: encodeURIComponent(metaWabaId),
      token,
      consulta: { fields: CAMPOS_WABA },
      esquema: respostaWaba,
    });
    return {
      id: lida.id,
      nome: lida.name ?? null,
      saude: lida.health_status ?? null,
      limiteMensagens: lida.whatsapp_business_manager_messaging_limit ?? null,
    };
  }

  async assinarWebhooks(token: string, metaWabaId: string): Promise<void> {
    await this.requisitar({
      operacao: 'assinarWebhooks',
      metodo: 'POST',
      caminho: `${encodeURIComponent(metaWabaId)}/subscribed_apps`,
      token,
      esquema: respostaSucesso,
    });
  }

  async cancelarAssinaturaWebhooks(token: string, metaWabaId: string): Promise<void> {
    await this.requisitar({
      operacao: 'cancelarAssinaturaWebhooks',
      metodo: 'DELETE',
      caminho: `${encodeURIComponent(metaWabaId)}/subscribed_apps`,
      token,
      esquema: respostaSucesso,
    });
  }

  async listarNumeros(token: string, metaWabaId: string): Promise<NumeroGraph[]> {
    // O teto é de 20 números por BM (guia): uma página de 100 cobre a WABA inteira.
    const lida = await this.requisitar({
      operacao: 'listarNumeros',
      metodo: 'GET',
      caminho: `${encodeURIComponent(metaWabaId)}/phone_numbers`,
      token,
      consulta: { fields: CAMPOS_NUMERO, limit: '100' },
      esquema: respostaNumeros,
    });
    return lida.data.map((numero) => ({
      metaNumeroId: numero.id,
      numeroExibicao: numero.display_phone_number,
      nomeVerificado: numero.verified_name ?? null,
      statusNome: numero.name_status ?? null,
      statusVerificacao: numero.code_verification_status ?? null,
      status: numero.status ?? null,
      qualidade: numero.quality_rating ?? null,
      plataforma: numero.platform_type ?? null,
      vazao: numero.throughput ?? null,
      saude: numero.health_status ?? null,
      limiteMensagens: numero.whatsapp_business_manager_messaging_limit ?? null,
    }));
  }

  async adicionarNumero(
    token: string,
    metaWabaId: string,
    numeroSemPais: string,
    nomeExibicao: string,
  ): Promise<{ metaNumeroId: string }> {
    const lida = await this.requisitar({
      operacao: 'adicionarNumero',
      metodo: 'POST',
      caminho: `${encodeURIComponent(metaWabaId)}/phone_numbers`,
      token,
      corpo: { cc: '55', phone_number: numeroSemPais, verified_name: nomeExibicao },
      esquema: respostaNumeroCriado,
    });
    return { metaNumeroId: lida.id };
  }

  async pedirCodigo(token: string, metaNumeroId: string): Promise<void> {
    await this.requisitar({
      operacao: 'pedirCodigo',
      metodo: 'POST',
      caminho: `${encodeURIComponent(metaNumeroId)}/request_code`,
      token,
      corpo: { code_method: 'SMS', language: 'pt_BR' },
      esquema: respostaSucesso,
    });
  }

  async confirmarCodigo(token: string, metaNumeroId: string, digitos: string): Promise<void> {
    await this.requisitar({
      operacao: 'confirmarCodigo',
      metodo: 'POST',
      caminho: `${encodeURIComponent(metaNumeroId)}/verify_code`,
      token,
      corpo: { code: digitos },
      esquema: respostaSucesso,
    });
  }

  async registrarNumero(token: string, metaNumeroId: string, pin: string): Promise<void> {
    await this.requisitar({
      operacao: 'registrarNumero',
      metodo: 'POST',
      caminho: `${encodeURIComponent(metaNumeroId)}/register`,
      token,
      corpo: { messaging_product: 'whatsapp', pin },
      esquema: respostaSucesso,
    });
  }

  private credenciais(): { appId: string; appSecret: string } {
    const { appId, appSecret } = this.opcoes;
    if (appId === null || appSecret === null) {
      throw new Error('integracao com a meta desativada: chamada a graph api sem credenciais');
    }
    return { appId, appSecret };
  }

  private url(caminho: string, consulta: Record<string, string>): URL {
    const base = this.opcoes.urlBase.replace(/\/+$/, '');
    const url = new URL(`${base}/${this.opcoes.versao}/${caminho}`);
    for (const [nome, valor] of Object.entries(consulta)) url.searchParams.set(nome, valor);
    return url;
  }

  private async requisitar<T>(requisicao: Requisicao<T>): Promise<T> {
    const { operacao, token } = requisicao;
    const consulta = { ...requisicao.consulta };
    const cabecalhos: Record<string, string> = { accept: 'application/json' };
    if (token !== undefined) {
      const { appSecret } = this.credenciais();
      cabecalhos['authorization'] = `Bearer ${token}`;
      consulta['appsecret_proof'] = createHmac('sha256', appSecret).update(token).digest('hex');
    }
    if (requisicao.corpo !== undefined) cabecalhos['content-type'] = 'application/json';
    const inicio = performance.now();
    let status: number;
    let texto: string;
    try {
      const resposta = await fetch(this.url(requisicao.caminho, consulta), {
        method: requisicao.metodo,
        headers: cabecalhos,
        ...(requisicao.corpo === undefined ? {} : { body: JSON.stringify(requisicao.corpo) }),
        signal: AbortSignal.timeout(this.opcoes.timeoutMs),
        redirect: 'error',
      });
      status = resposta.status;
      texto = await resposta.text();
    } catch (erro) {
      const tempoEsgotado = nomeDoErro(erro) === 'TimeoutError';
      this.registro.warn(
        { operacao, duracaoMs: Math.round(performance.now() - inicio), tempoEsgotado },
        'falha de rede na chamada a meta',
      );
      throw new FalhaMeta(operacao, null, null, null);
    }
    const duracaoMs = Math.round(performance.now() - inicio);
    const json = lerJson(texto);
    if (status < 200 || status >= 300) {
      const erro = envelopeErro.safeParse(json).data?.error;
      const codigo = erro?.code ?? null;
      const subcodigo = erro?.error_subcode ?? null;
      this.registro.warn(
        { operacao, status, duracaoMs, codigoMeta: codigo, subcodigoMeta: subcodigo },
        'erro da meta',
      );
      throw new FalhaMeta(operacao, codigo, subcodigo, status);
    }
    const lida = requisicao.esquema.safeParse(json);
    if (!lida.success) {
      this.registro.warn({ operacao, status, duracaoMs }, 'resposta da meta fora do formato');
      throw new FalhaMeta(operacao, null, null, status);
    }
    this.registro.info({ operacao, status, duracaoMs }, 'chamada a meta');
    return lida.data;
  }
}
