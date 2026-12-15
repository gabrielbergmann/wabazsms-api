import { createHmac } from 'node:crypto';
import { z } from 'zod';
import type {
  BmDaConta,
  BmGraph,
  MetaGraphPorta,
  NumeroGraph,
  OrigemWaba,
  TokenInspecionado,
  WabaGraph,
} from '../../aplicacao/portas/meta-graph.porta';
import type { MotivoSaude } from '../../dominio/conta-meta';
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
  /** Configuração "Geral" do Login do Facebook para Empresas, com token de usuário. */
  configId: string | null;
  /** Tela do app que recebe a volta da Meta; igual à cadastrada no app da Meta. */
  urlRetorno: string;
  timeoutMs: number;
}

const URL_LOGIN = 'https://www.facebook.com';
const ARESTA_WABAS: Record<OrigemWaba, string> = {
  PROPRIA: 'owned_whatsapp_business_accounts',
  CLIENTE: 'client_whatsapp_business_accounts',
};
/** Itens por página e páginas lidas por lista: 1000 itens, bem acima do que um login libera. */
const ITENS_POR_PAGINA = 100;
const PAGINAS_MAXIMAS = 10;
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

/** Textos da Meta guardados e exibidos: tamanho e quantidade com teto. */
const TEXTO_MOTIVO_MAXIMO = 500;
const MOTIVOS_MAXIMOS = 10;

const erroSaude = z.object({
  error_code: z.number().int().nullable().catch(null),
  error_description: z.string().trim().min(1),
  possible_solution: z.string().trim().min(1).nullable().catch(null),
});
const entidadeSaude = z.object({
  entity_type: z.string(),
  errors: z.array(z.unknown()).catch([]),
});
const entidadesSaude = z.object({ entities: z.array(z.unknown()) });

/** `health_status.entities[].errors`; item fora do formato documentado é ignorado (ADR-022). */
function lerMotivosSaude(valor: unknown): MotivoSaude[] {
  const lida = entidadesSaude.safeParse(valor);
  if (!lida.success) return [];
  const motivos = lida.data.entities.flatMap((item) => {
    const entidade = entidadeSaude.safeParse(item);
    if (!entidade.success) return [];
    return entidade.data.errors.flatMap((erro) => {
      const motivo = erroSaude.safeParse(erro);
      if (!motivo.success) return [];
      return {
        entidade: entidade.data.entity_type.slice(0, TEXTO_MOTIVO_MAXIMO),
        codigo: motivo.data.error_code,
        descricao: motivo.data.error_description.slice(0, TEXTO_MOTIVO_MAXIMO),
        solucao: motivo.data.possible_solution?.slice(0, TEXTO_MOTIVO_MAXIMO) ?? null,
      };
    });
  });
  return motivos.slice(0, MOTIVOS_MAXIMOS);
}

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
/** Formato desconhecido de `target_ids` é lido como lista vazia: nunca como "todos". */
const idsLiberados = z.array(z.string()).catch([]);
const respostaInspecao = z.object({
  data: z.object({
    app_id: z.string(),
    is_valid: z.boolean(),
    /** Segundos desde 1970; `0` quando não vence. */
    expires_at: z.number().optional(),
    scopes: z.array(z.string()).default([]),
    granular_scopes: z
      .array(z.object({ scope: z.string(), target_ids: idsLiberados.optional() }))
      .default([]),
  }),
});
const respostaBm = z.object({
  id: z.string().min(1),
  name: textoLivre.optional(),
  whatsapp_business_manager_messaging_limit: textoLivre.optional(),
});
const respostaWaba = respostaBm.extend({ health_status: z.unknown().optional() });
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
const proximaPagina = z
  .object({ next: z.string().optional(), cursors: z.object({ after: z.string() }).optional() })
  .optional();
const respostaNumeros = z.object({ data: z.array(respostaNumero) });
const respostaNumeroCriado = z.object({ id: z.string().min(1) });
const respostaSucesso = z.object({ success: z.literal(true) });

/** Código numérico do erro; outro formato vira nulo sem descartar o outro campo. */
const codigoErro = z
  .unknown()
  .optional()
  .transform((valor) => (typeof valor === 'number' && Number.isInteger(valor) ? valor : null));
/** Texto do erro; vazio ou outro formato vira nulo. */
const textoErro = z
  .unknown()
  .optional()
  .transform((valor) => (typeof valor === 'string' && valor.trim() !== '' ? valor : null));
const envelopeErro = z.object({
  error: z.object({
    code: codigoErro,
    error_subcode: codigoErro,
    message: textoErro,
    error_user_msg: textoErro,
    error_data: z.object({ details: textoErro }).optional().catch(undefined),
  }),
});
const MOTIVO_ERRO_MAXIMO = 300;

/** Explicação da Meta para o cliente (ADR-023): uma linha, curta e sem os segredos enviados. */
function motivoDoErro(
  erro: z.infer<typeof envelopeErro>['error'] | undefined,
  segredos: readonly string[],
): string | null {
  const texto = erro?.error_user_msg ?? erro?.error_data?.details ?? erro?.message ?? null;
  if (texto === null) return null;
  return segredos
    .filter((segredo) => segredo !== '')
    .reduce((limpo, segredo) => limpo.replaceAll(segredo, '[oculto]'), texto)
    .replace(/\bEAA\w+/g, '[oculto]')
    .replace(/^\(#\d+\)\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MOTIVO_ERRO_MAXIMO);
}

/** PIN do `register` e código do `verify_code`. */
function segredosDoCorpo(corpo: Record<string, unknown> | undefined): string[] {
  return [corpo?.['pin'], corpo?.['code']].filter((valor) => typeof valor === 'string');
}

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

function integracaoSemCredenciais(): Error {
  return new Error('integracao com a meta desativada: chamada a graph api sem credenciais');
}

function paraWabaGraph(lida: z.infer<typeof respostaWaba>): WabaGraph {
  return {
    id: lida.id,
    nome: lida.name ?? null,
    saude: saude.parse(lida.health_status),
    motivosSaude: lerMotivosSaude(lida.health_status),
    limiteMensagens: lida.whatsapp_business_manager_messaging_limit ?? null,
  };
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

  urlLogin(estado: string): string {
    const { appId, configId } = this.opcoes;
    if (appId === null || configId === null) throw integracaoSemCredenciais();
    const url = new URL(`${URL_LOGIN}/${this.opcoes.versao}/dialog/oauth`);
    url.searchParams.set('client_id', appId);
    url.searchParams.set('config_id', configId);
    url.searchParams.set('redirect_uri', this.opcoes.urlRetorno);
    url.searchParams.set('state', estado);
    url.searchParams.set('response_type', 'code');
    return url.toString();
  }

  async trocarCodigoPorToken(codigo: string): Promise<string> {
    const { appId, appSecret } = this.credenciais();
    const lida = await this.requisitar({
      operacao: 'trocarCodigoPorToken',
      metodo: 'GET',
      caminho: 'oauth/access_token',
      consulta: {
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: this.opcoes.urlRetorno,
        code: codigo,
      },
      esquema: respostaToken,
    });
    return lida.access_token;
  }

  async inspecionarToken(token: string): Promise<TokenInspecionado> {
    const { appId, appSecret } = this.credenciais();
    const { data } = await this.requisitar({
      operacao: 'inspecionarToken',
      metodo: 'GET',
      caminho: 'debug_token',
      consulta: { input_token: token, access_token: `${appId}|${appSecret}` },
      esquema: respostaInspecao,
    });
    const alvos = new Map(data.granular_scopes.map((item) => [item.scope, item.target_ids]));
    return {
      valido: data.is_valid && data.app_id === appId,
      expira: data.expires_at !== 0,
      permissoes: new Map(data.scopes.map((nome) => [nome, alvos.get(nome) ?? null])),
    };
  }

  async alongarToken(token: string): Promise<string> {
    const { appId, appSecret } = this.credenciais();
    const lida = await this.requisitar({
      operacao: 'alongarToken',
      metodo: 'GET',
      caminho: 'oauth/access_token',
      consulta: {
        grant_type: 'fb_exchange_token',
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: token,
      },
      esquema: respostaToken,
    });
    return lida.access_token;
  }

  async listarBms(token: string): Promise<BmDaConta[]> {
    const lidas = await this.listarTudo({
      operacao: 'listarBms',
      caminho: 'me/businesses',
      token,
      campos: 'id,name',
      item: respostaBm,
    });
    return lidas.map((bm) => ({ id: bm.id, nome: bm.name ?? null }));
  }

  async listarWabasDaBm(token: string, metaBmId: string, origem: OrigemWaba): Promise<WabaGraph[]> {
    const lidas = await this.listarTudo({
      operacao: 'listarWabasDaBm',
      caminho: `${encodeURIComponent(metaBmId)}/${ARESTA_WABAS[origem]}`,
      token,
      campos: CAMPOS_WABA,
      item: respostaWaba,
    });
    return lidas.map(paraWabaGraph);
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
    return paraWabaGraph(lida);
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
    numeroCompleto: string,
    nomeExibicao: string,
  ): Promise<{ metaNumeroId: string }> {
    const lida = await this.requisitar({
      operacao: 'adicionarNumero',
      metodo: 'POST',
      caminho: `${encodeURIComponent(metaWabaId)}/phone_numbers`,
      token,
      corpo: { cc: '55', phone_number: numeroCompleto, verified_name: nomeExibicao },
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

  /** Lê uma lista inteira da Graph API, página a página (`paging.cursors.after`). */
  private async listarTudo<T>(lista: {
    operacao: string;
    caminho: string;
    token: string;
    campos: string;
    item: z.ZodType<T>;
  }): Promise<T[]> {
    const esquema = z.object({ data: z.array(lista.item), paging: proximaPagina });
    const itens: T[] = [];
    let depois: string | undefined;
    for (let pagina = 0; pagina < PAGINAS_MAXIMAS; pagina += 1) {
      const lida = await this.requisitar({
        operacao: lista.operacao,
        metodo: 'GET',
        caminho: lista.caminho,
        token: lista.token,
        consulta: {
          fields: lista.campos,
          limit: String(ITENS_POR_PAGINA),
          ...(depois === undefined ? {} : { after: depois }),
        },
        esquema,
      });
      itens.push(...lida.data);
      depois = lida.paging?.next === undefined ? undefined : lida.paging.cursors?.after;
      if (depois === undefined) break;
    }
    return itens;
  }

  private credenciais(): { appId: string; appSecret: string } {
    const { appId, appSecret } = this.opcoes;
    if (appId === null || appSecret === null) {
      throw integracaoSemCredenciais();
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
    const segredos = segredosDoCorpo(requisicao.corpo);
    if (token !== undefined) {
      const { appSecret } = this.credenciais();
      cabecalhos['authorization'] = `Bearer ${token}`;
      const prova = createHmac('sha256', appSecret).update(token).digest('hex');
      consulta['appsecret_proof'] = prova;
      segredos.push(token, appSecret, prova);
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
      // Sem token é a troca de código do login: o motivo não é mostrado a ninguém.
      const motivo = token === undefined ? null : motivoDoErro(erro, segredos);
      throw new FalhaMeta(operacao, codigo, subcodigo, status, motivo);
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
