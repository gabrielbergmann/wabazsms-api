import { z } from 'zod';
import { duracaoIsoEmSegundos } from '../../dominio/duracao-iso';

/**
 * Chave mestra de EXEMPLO, só para ambiente local (ADR-001.3 da spec 001). Não é segredo:
 * está no repositório e no .env.example. Em produção a API recusa subir com ela.
 */
export const CHAVE_MESTRA_LOCAL = '86Afl9r810Xh6ANzo+SaCwOXVhSM/Fm0iRBkk4y+yD8=';

/** Padrões válidos em todos os ambientes (não dependem de onde a API roda). */
const PADROES_GERAIS: Readonly<Record<string, string>> = {
  NODE_ENV: 'development',
  PORTA: '3333',
  LOG_NIVEL: 'info',
  LOG_LEGIVEL: 'false',
  PROXY_CONFIAVEL_SALTOS: '0',
  CHAVE_MESTRA_VERSAO: '1',
  IDEMPOTENCIA_VALIDADE_HORAS: '24',
  IDEMPOTENCIA_TRAVA_SEGUNDOS: '60',
  LIMITE_AUTENTICACAO_POR_MINUTO: '10',
  LIMITE_FINANCEIRO_POR_MINUTO: '30',
  LIMITE_API_PUBLICA_POR_MINUTO: '120',
  LIMITE_META_POR_MINUTO: '10',
  SMTP_SEGURO: 'false',
  S3_REGIAO: 'us-east-1',
  S3_FORCAR_CAMINHO: 'true',
  // Identidade e acesso (spec 002; DP-22 e RNF02 da spec).
  SESSAO_DURACAO_SEGUNDOS: '604800',
  SESSAO_INATIVIDADE_SEGUNDOS: '86400',
  SENHA_ARGON2_MEMORIA_KIB: '19456',
  SENHA_ARGON2_ITERACOES: '2',
  SENHA_ARGON2_PARALELISMO: '1',
  CONFIRMACAO_EMAIL_VALIDADE_SEGUNDOS: '86400',
  REDEFINICAO_SENHA_VALIDADE_SEGUNDOS: '1800',
  LOGIN_FALHAS_MAXIMAS_POR_CONTA: '10',
  LOGIN_JANELA_FALHAS_SEGUNDOS: '900',
  LOGIN_BLOQUEIO_SEGUNDOS: '900',
  REENVIO_CONFIRMACAO_POR_HORA: '3',
  TURNSTILE_SITEVERIFY_URL: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  TURNSTILE_VERIFICAR_HOSTNAME: 'true',
  GOOGLE_OAUTH_EMISSOR_URL: 'https://accounts.google.com',
  DOIS_FATORES_EMISSOR: 'WabazSMS',
  // Organizações, equipe e notificações no app (spec 003; DP-22).
  CONVITE_VALIDADE_SEGUNDOS: '604800',
  CONVITE_REENVIO_INTERVALO_SEGUNDOS: '60',
  CONVITES_PENDENTES_MAXIMO: '50',
  SSE_HEARTBEAT_SEGUNDOS: '25',
  NOTIFICACOES_RETENCAO_DIAS: '90',
  // Provedores e roteamento (spec 005).
  PROVEDORES_OFERTAS_INTERVALO_SEGUNDOS: '30',
  PROVEDORES_OFERTAS_TTL_SEGUNDOS: '60',
  PROVEDORES_SALDO_INTERVALO_SEGUNDOS: '600',
  PROVEDORES_SALDO_ALERTA_CENTAVOS: '10000',
  PROVEDORES_FALHAS_PARA_RETIRADA: '5',
  PROVEDORES_RETIRADA_SEGUNDOS: '900',
  PROVEDORES_TIMEOUT_MS: '8000',
  PROVEDORES_COMPRA_TIMEOUT_MS: '5000',
  PROVEDORES_WEBHOOK_TOLERANCIA_SEGUNDOS: '300',
  PROVEDORES_REPETICAO_SEGUNDOS: '30',
  PROVEDORES_RETENCAO_CODIGO_DIAS: '30',
  ROTEAMENTO_TAXA_ENTREGA_DIAS: '7',
  ROTEAMENTO_AMOSTRA_MINIMA: '20',
  ROTEAMENTO_TAXA_PADRAO_PERCENTUAL: '50',
  COTACAO_DOLAR_DIAS_AVISO: '7',
  PROVEDOR_SIMULADO_ATRASO_CODIGO_SEGUNDOS: '8',
  PROVEDOR_SIMULADO_COMPORTAMENTO: 'ENTREGA',
  PROVEDOR_SIMULADO_CUSTO_CENTAVOS: '300',
  // Carteira e recarga Pix (spec 004).
  MERCADO_PAGO_PIX_EXPIRACAO: 'PT30M',
  MERCADO_PAGO_WEBHOOK_TOLERANCIA_SEGUNDOS: '300',
  MERCADO_PAGO_TIMEOUT_MS: '10000',
  PAGAMENTOS_VARREDURA_INTERVALO_SEGUNDOS: '120',
  CARTEIRA_EXPORTACAO_MAXIMO_LINHAS: '50000',
  // Pedidos de número (spec 006).
  PEDIDOS_JANELA_SEGUNDOS: '1200',
  PEDIDOS_TENTATIVAS_BRONZE: '1',
  PEDIDOS_TENTATIVAS_SILVER: '2',
  PEDIDOS_TENTATIVAS_GOLD: '3',
  PEDIDOS_LIMITE_EM_ANDAMENTO: '30',
  PEDIDOS_ORCAMENTO_OBTER_NUMERO_MS: '10000',
  PEDIDOS_TEMPO_MINIMO_TENTATIVA_SEGUNDOS: '120',
  PEDIDOS_NOVO_SMS_INTERVALO_SEGUNDOS: '60',
  PEDIDOS_RETENCAO_CODIGO_DIAS: '30',
  PEDIDOS_VARREDURA_INTERVALO_SEGUNDOS: '60',
  // Integração com a Meta (spec 007). Sem as credenciais, o recurso fica desativado (DP-11).
  META_GRAPH_VERSAO: 'v27.0',
  META_GRAPH_URL_BASE: 'https://graph.facebook.com',
  META_EMBEDDED_SIGNUP_VERSAO: 'v4',
  META_HTTP_TEMPO_LIMITE_MS: '10000',
  META_SINCRONIZACAO_INTERVALO_MS: '21600000',
  META_SINCRONIZACAO_INTERVALO_MINIMO_MS: '60000',
  META_ATIVACAO_TENTATIVAS: '5',
  META_ATIVACAO_VARREDURA_MS: '60000',
  META_ATIVACAO_PRAZO_MAXIMO_MS: '86400000',
  // Landings de verificação (spec 008; DP-05, DP-22).
  LANDING_URL_PROTOCOLO: 'https',
  LANDING_PREVIA_VALIDADE_SEGUNDOS: '1800',
  LANDING_AVISO_ANTECEDENCIA_MS: '21600000',
  LANDING_RENOVACAO_JANELA_DIAS: '7',
  LANDING_RETENCAO_DIAS: '30',
  LANDING_VARREDURA_MS: '300000',
  LANDING_MAXIMO_POR_ORGANIZACAO: '20',
  LIMITE_LANDING_IMAGENS_POR_MINUTO: '30',
  LIMITE_LANDING_PUBLICA_POR_MINUTO: '120',
  IMAGEM_TAMANHO_MAXIMO_BYTES: '5242880',
  IMAGEM_DIMENSAO_MAXIMA_PIXELS: '4000',
  // API pública e webhooks de saída (spec 009; DP-22).
  API_CHAVES_MAXIMO_POR_ORGANIZACAO: '20',
  LIMITE_API_PUBLICA_FALHAS_POR_MINUTO: '30',
  WEBHOOKS_MAXIMO_POR_ORGANIZACAO: '10',
  WEBHOOKS_TEMPO_LIMITE_MS: '10000',
  WEBHOOKS_TENTATIVAS: '8',
  WEBHOOKS_ATRASO_INICIAL_MS: '30000',
  WEBHOOKS_FALHAS_PARA_DESATIVAR: '10',
  WEBHOOKS_RETENCAO_DIAS: '30',
  WEBHOOKS_CONCORRENCIA: '10',
  WEBHOOKS_PERMITIR_REDE_PRIVADA: 'false',
  // Administração da plataforma (spec 010; RNF03, RF26).
  LIMITE_PLATAFORMA_POR_MINUTO: '60',
  // Extensão de navegador (spec 012): lista vazia desliga o recurso.
  EXTENSAO_IDS: '',
  LIMITE_EXTENSAO_POR_MINUTO: '60',
  PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS: '1000000',
};

/**
 * Secret key de TESTE oficial do Turnstile ("sempre passa"), só para o ambiente local
 * (DP-16). Não é segredo: está na documentação da Cloudflare. Produção recusa subir com ela.
 */
export const TURNSTILE_SECRET_TESTE = '1x0000000000000000000000000000000AA';

/** Secret keys de teste da Cloudflare: `1x`, `2x` ou `3x` seguidos de zeros (guia do Turnstile). */
const SECRET_TURNSTILE_TESTE = /^[123]x0+[A-Z]{2}$/;

/** Padrões que só valem fora de produção: apontam para o compose.yaml local. */
const PADROES_LOCAIS: Readonly<Record<string, string>> = {
  API_URL: 'http://localhost:3333',
  APP_URL: 'http://localhost:5180',
  BANCO_URL: 'postgresql://wabazsms:wabazsms@localhost:54329/wabazsms',
  REDIS_URL: 'redis://localhost:63799',
  CHAVE_MESTRA: CHAVE_MESTRA_LOCAL,
  EMAIL_ADAPTADOR: 'smtp',
  EMAIL_REMETENTE: 'WabazSMS <nao-responda@wabazsms.localhost>',
  SMTP_HOST: 'localhost',
  SMTP_PORTA: '1125',
  S3_ENDPOINT: 'http://localhost:9300',
  S3_ACCESS_KEY_ID: 'wabazsms-local',
  S3_SECRET_ACCESS_KEY: 'wabazsms-local-segredo',
  S3_BUCKET: 'wabazsms-local',
  TURNSTILE_SECRET_KEY: TURNSTILE_SECRET_TESTE,
  TURNSTILE_VERIFICAR_HOSTNAME: 'false',
  // Cotação de exemplo do ambiente local; em produção o valor inicial é obrigatório (DP-20).
  COTACAO_DOLAR_INICIAL: '5.430000',
  COTACAO_DOLAR_INICIAL_DATA: '2026-12-02',
  // Pix simulado e Termos de exemplo (spec 004); produção exige os valores reais.
  PAGAMENTOS_ADAPTADOR: 'simulado',
  TERMOS_VERSAO_ATUAL: '2026-12-03',
  TERMOS_URL: 'http://localhost:5180/termos',
  // Landings (spec 008): navegadores resolvem `*.localhost` para o próprio computador.
  LANDING_DOMINIO_BASE: 'lp.localhost',
  LANDING_URL_PROTOCOLO: 'http',
  LANDING_URL_PORTA: '3333',
};

const inteiroPositivo = z.coerce.number().int().positive();
const urlHttp = z.url({ protocol: /^https?$/ });

/** Decimal com ponto e até 6 casas, entre 1 e 20 (mesma regra da `CotacaoDolar`). */
const cotacaoDolar = z
  .string()
  .regex(/^\d{1,2}(\.\d{1,6})?$/)
  .refine((valor) => Number(valor) >= 1 && Number(valor) <= 20);

/** Prazo do Pix no Mercado Pago: duração ISO 8601 de 30 minutos a 30 dias (guia). */
const PIX_EXPIRACAO_MINIMA_SEGUNDOS = 30 * 60;
const PIX_EXPIRACAO_MAXIMA_SEGUNDOS = 30 * 24 * 60 * 60;
const expiracaoPix = z.string().refine((valor) => {
  const segundos = duracaoIsoEmSegundos(valor);
  return (
    segundos !== null &&
    segundos >= PIX_EXPIRACAO_MINIMA_SEGUNDOS &&
    segundos <= PIX_EXPIRACAO_MAXIMA_SEGUNDOS
  );
});

/** Nome de domínio em minúsculas, com pelo menos dois rótulos (ex.: `lp.cronn.dev`). */
const dominioLanding = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^(?=.{4,200}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/,
  );

const chaveMestra = z.base64().refine((valor) => Buffer.from(valor, 'base64').length === 32, {
  error: 'precisa ter 32 bytes em base64',
});

/** Ids de extensão do Chromium (32 letras de `a` a `p`), separados por vírgula. */
const idsExtensao = z
  .string()
  .transform((valor) =>
    valor
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id !== ''),
  )
  .pipe(z.array(z.string().regex(/^[a-p]{32}$/)));

export const esquemaAmbiente = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORTA: z.coerce.number().int().min(1).max(65535),
    API_URL: urlHttp,
    APP_URL: urlHttp,
    LOG_NIVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']),
    LOG_LEGIVEL: z.stringbool(),
    PROXY_CONFIAVEL_SALTOS: z.coerce.number().int().min(0),

    BANCO_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),

    CHAVE_MESTRA: chaveMestra,
    CHAVE_MESTRA_VERSAO: inteiroPositivo,

    IDEMPOTENCIA_VALIDADE_HORAS: inteiroPositivo,
    IDEMPOTENCIA_TRAVA_SEGUNDOS: inteiroPositivo,

    LIMITE_AUTENTICACAO_POR_MINUTO: inteiroPositivo,
    LIMITE_FINANCEIRO_POR_MINUTO: inteiroPositivo,
    LIMITE_API_PUBLICA_POR_MINUTO: inteiroPositivo,
    LIMITE_META_POR_MINUTO: inteiroPositivo,
    LIMITE_LANDING_IMAGENS_POR_MINUTO: inteiroPositivo,
    LIMITE_LANDING_PUBLICA_POR_MINUTO: inteiroPositivo,
    LIMITE_PLATAFORMA_POR_MINUTO: inteiroPositivo,
    LIMITE_EXTENSAO_POR_MINUTO: inteiroPositivo,

    EMAIL_ADAPTADOR: z.enum(['smtp', 'ses']),
    EMAIL_REMETENTE: z.string().min(3),
    EMAIL_RESPONDER_PARA: z.email().optional(),
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORTA: z.coerce.number().int().min(1).max(65535).optional(),
    SMTP_SEGURO: z.stringbool(),
    SMTP_USUARIO: z.string().min(1).optional(),
    SMTP_SENHA: z.string().min(1).optional(),
    SES_REGIAO: z.string().min(1).optional(),
    SES_CONFIGURATION_SET: z.string().min(1).optional(),

    S3_ENDPOINT: urlHttp,
    S3_REGIAO: z.string().min(1),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    S3_BUCKET: z.string().min(3),
    S3_FORCAR_CAMINHO: z.stringbool(),

    SESSAO_DURACAO_SEGUNDOS: inteiroPositivo,
    SESSAO_INATIVIDADE_SEGUNDOS: inteiroPositivo,
    SENHA_ARGON2_MEMORIA_KIB: z.coerce.number().int().min(8192),
    SENHA_ARGON2_ITERACOES: inteiroPositivo,
    SENHA_ARGON2_PARALELISMO: inteiroPositivo,
    CONFIRMACAO_EMAIL_VALIDADE_SEGUNDOS: inteiroPositivo,
    REDEFINICAO_SENHA_VALIDADE_SEGUNDOS: inteiroPositivo,
    LOGIN_FALHAS_MAXIMAS_POR_CONTA: inteiroPositivo,
    LOGIN_JANELA_FALHAS_SEGUNDOS: inteiroPositivo,
    LOGIN_BLOQUEIO_SEGUNDOS: inteiroPositivo,
    REENVIO_CONFIRMACAO_POR_HORA: inteiroPositivo,
    CONVITE_VALIDADE_SEGUNDOS: inteiroPositivo,
    CONVITE_REENVIO_INTERVALO_SEGUNDOS: inteiroPositivo,
    CONVITES_PENDENTES_MAXIMO: inteiroPositivo,
    SSE_HEARTBEAT_SEGUNDOS: inteiroPositivo,
    NOTIFICACOES_RETENCAO_DIAS: inteiroPositivo,

    TURNSTILE_SECRET_KEY: z.string().min(1),
    TURNSTILE_SITEVERIFY_URL: urlHttp,
    TURNSTILE_HOSTNAMES_PERMITIDOS: z
      .string()
      .optional()
      .transform((valor) =>
        (valor ?? '')
          .split(',')
          .map((hostname) => hostname.trim().toLowerCase())
          .filter((hostname) => hostname !== ''),
      ),
    TURNSTILE_VERIFICAR_HOSTNAME: z.stringbool(),

    GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_OAUTH_REDIRECT_URI: urlHttp.optional(),
    GOOGLE_OAUTH_EMISSOR_URL: urlHttp,
    DOIS_FATORES_EMISSOR: z.string().min(1).max(40),

    PROVEDORES_OFERTAS_INTERVALO_SEGUNDOS: inteiroPositivo,
    PROVEDORES_OFERTAS_TTL_SEGUNDOS: inteiroPositivo,
    PROVEDORES_SALDO_INTERVALO_SEGUNDOS: inteiroPositivo,
    PROVEDORES_SALDO_ALERTA_CENTAVOS: z.coerce.bigint().nonnegative(),
    PROVEDORES_FALHAS_PARA_RETIRADA: inteiroPositivo,
    PROVEDORES_RETIRADA_SEGUNDOS: inteiroPositivo,
    PROVEDORES_TIMEOUT_MS: inteiroPositivo,
    PROVEDORES_COMPRA_TIMEOUT_MS: inteiroPositivo,
    PROVEDORES_WEBHOOK_TOLERANCIA_SEGUNDOS: inteiroPositivo,
    PROVEDORES_REPETICAO_SEGUNDOS: inteiroPositivo,
    PROVEDORES_RETENCAO_CODIGO_DIAS: inteiroPositivo,
    ROTEAMENTO_TAXA_ENTREGA_DIAS: inteiroPositivo,
    ROTEAMENTO_AMOSTRA_MINIMA: inteiroPositivo,
    ROTEAMENTO_TAXA_PADRAO_PERCENTUAL: z.coerce.number().min(0).max(100),
    COTACAO_DOLAR_INICIAL: cotacaoDolar,
    COTACAO_DOLAR_INICIAL_DATA: z.iso.date(),
    COTACAO_DOLAR_DIAS_AVISO: inteiroPositivo,
    PROVEDOR_SIMULADO_ATRASO_CODIGO_SEGUNDOS: z.coerce.number().int().min(0),
    PROVEDOR_SIMULADO_COMPORTAMENTO: z.enum(['ENTREGA', 'SEM_CODIGO', 'SEM_NUMERO', 'LENTO']),
    PROVEDOR_SIMULADO_CUSTO_CENTAVOS: z.coerce.bigint().positive(),

    PAGAMENTOS_ADAPTADOR: z.enum(['mercado-pago', 'simulado']),
    MERCADO_PAGO_API_URL: urlHttp.optional(),
    MERCADO_PAGO_ACCESS_TOKEN: z.string().min(1).optional(),
    MERCADO_PAGO_WEBHOOK_SEGREDO: z.string().min(1).optional(),
    MERCADO_PAGO_APLICACAO_ID: z.string().min(1).optional(),
    MERCADO_PAGO_PIX_EXPIRACAO: expiracaoPix,
    MERCADO_PAGO_WEBHOOK_TOLERANCIA_SEGUNDOS: inteiroPositivo,
    MERCADO_PAGO_TIMEOUT_MS: inteiroPositivo,
    PAGAMENTOS_VARREDURA_INTERVALO_SEGUNDOS: inteiroPositivo,
    TERMOS_VERSAO_ATUAL: z.string().trim().min(1).max(50),
    TERMOS_URL: urlHttp,
    CARTEIRA_EXPORTACAO_MAXIMO_LINHAS: inteiroPositivo,

    PEDIDOS_JANELA_SEGUNDOS: inteiroPositivo,
    PEDIDOS_TENTATIVAS_BRONZE: inteiroPositivo,
    PEDIDOS_TENTATIVAS_SILVER: inteiroPositivo,
    PEDIDOS_TENTATIVAS_GOLD: inteiroPositivo,
    PEDIDOS_LIMITE_EM_ANDAMENTO: inteiroPositivo,
    PEDIDOS_ORCAMENTO_OBTER_NUMERO_MS: inteiroPositivo,
    PEDIDOS_TEMPO_MINIMO_TENTATIVA_SEGUNDOS: inteiroPositivo,
    PEDIDOS_NOVO_SMS_INTERVALO_SEGUNDOS: inteiroPositivo,
    PEDIDOS_RETENCAO_CODIGO_DIAS: inteiroPositivo,
    PEDIDOS_VARREDURA_INTERVALO_SEGUNDOS: inteiroPositivo,

    META_APP_ID: z
      .string()
      .regex(/^\d{1,32}$/)
      .optional(),
    META_APP_SECRET: z.string().min(1).optional(),
    META_CONFIG_ID: z
      .string()
      .regex(/^\d{1,32}$/)
      .optional(),
    META_WEBHOOK_TOKEN_VERIFICACAO: z.string().min(16).optional(),
    META_GRAPH_VERSAO: z.string().regex(/^v\d{1,3}\.\d$/),
    META_GRAPH_URL_BASE: urlHttp,
    META_EMBEDDED_SIGNUP_VERSAO: z.enum(['v4', 'v5']),
    META_HTTP_TEMPO_LIMITE_MS: inteiroPositivo,
    META_SINCRONIZACAO_INTERVALO_MS: inteiroPositivo,
    META_SINCRONIZACAO_INTERVALO_MINIMO_MS: inteiroPositivo,
    META_ATIVACAO_TENTATIVAS: inteiroPositivo,
    META_ATIVACAO_VARREDURA_MS: inteiroPositivo,
    META_ATIVACAO_PRAZO_MAXIMO_MS: inteiroPositivo,

    LANDING_DOMINIO_BASE: dominioLanding,
    LANDING_URL_PROTOCOLO: z.enum(['http', 'https']),
    LANDING_URL_PORTA: z.coerce.number().int().min(1).max(65535).optional(),
    LANDING_PREVIA_VALIDADE_SEGUNDOS: inteiroPositivo,
    LANDING_AVISO_ANTECEDENCIA_MS: inteiroPositivo,
    LANDING_RENOVACAO_JANELA_DIAS: z.coerce.number().int().min(0),
    LANDING_RETENCAO_DIAS: inteiroPositivo,
    LANDING_VARREDURA_MS: inteiroPositivo,
    LANDING_MAXIMO_POR_ORGANIZACAO: inteiroPositivo,
    IMAGEM_TAMANHO_MAXIMO_BYTES: inteiroPositivo,
    IMAGEM_DIMENSAO_MAXIMA_PIXELS: inteiroPositivo,

    API_CHAVES_MAXIMO_POR_ORGANIZACAO: inteiroPositivo,
    LIMITE_API_PUBLICA_FALHAS_POR_MINUTO: inteiroPositivo,
    WEBHOOKS_MAXIMO_POR_ORGANIZACAO: inteiroPositivo,
    WEBHOOKS_TEMPO_LIMITE_MS: inteiroPositivo,
    WEBHOOKS_TENTATIVAS: inteiroPositivo,
    WEBHOOKS_ATRASO_INICIAL_MS: inteiroPositivo,
    WEBHOOKS_FALHAS_PARA_DESATIVAR: inteiroPositivo,
    WEBHOOKS_RETENCAO_DIAS: inteiroPositivo,
    WEBHOOKS_CONCORRENCIA: inteiroPositivo,
    WEBHOOKS_PERMITIR_REDE_PRIVADA: z.stringbool(),

    EXTENSAO_IDS: idsExtensao,

    PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS: z.coerce.bigint().positive(),
  })
  .superRefine((ambiente, contexto) => {
    const exigir = (campo: string, condicao: boolean): void => {
      if (!condicao) {
        contexto.addIssue({ code: 'custom', path: [campo], message: 'valor não permitido' });
      }
    };

    if (ambiente.EMAIL_ADAPTADOR === 'smtp') {
      exigir('SMTP_HOST', ambiente.SMTP_HOST !== undefined);
      exigir('SMTP_PORTA', ambiente.SMTP_PORTA !== undefined);
    } else {
      exigir('SES_REGIAO', ambiente.SES_REGIAO !== undefined);
    }

    // Google: as três credenciais juntas, ou nenhuma (recurso desativado, DP-16).
    const credenciaisGoogle = [
      ambiente.GOOGLE_OAUTH_CLIENT_ID,
      ambiente.GOOGLE_OAUTH_CLIENT_SECRET,
      ambiente.GOOGLE_OAUTH_REDIRECT_URI,
    ].filter((valor) => valor !== undefined).length;
    exigir('GOOGLE_OAUTH_CLIENT_ID', credenciaisGoogle === 0 || credenciaisGoogle === 3);

    // Spec 007: as três credenciais da Meta juntas, ou nenhuma (recurso desativado, DP-11);
    // com credenciais, o token de verificação do webhook é obrigatório.
    const credenciaisMeta = [
      ambiente.META_APP_ID,
      ambiente.META_APP_SECRET,
      ambiente.META_CONFIG_ID,
    ].filter((valor) => valor !== undefined).length;
    exigir('META_APP_ID', credenciaisMeta === 0 || credenciaisMeta === 3);
    if (credenciaisMeta === 3) {
      exigir(
        'META_WEBHOOK_TOKEN_VERIFICACAO',
        ambiente.META_WEBHOOK_TOKEN_VERIFICACAO !== undefined,
      );
    }
    if (ambiente.NODE_ENV === 'production') {
      exigir('META_GRAPH_URL_BASE', new URL(ambiente.META_GRAPH_URL_BASE).protocol === 'https:');
    }

    // Spec 004: com o Mercado Pago, URL e credenciais são obrigatórias.
    if (ambiente.PAGAMENTOS_ADAPTADOR === 'mercado-pago') {
      exigir('MERCADO_PAGO_API_URL', ambiente.MERCADO_PAGO_API_URL !== undefined);
      exigir('MERCADO_PAGO_ACCESS_TOKEN', ambiente.MERCADO_PAGO_ACCESS_TOKEN !== undefined);
      exigir('MERCADO_PAGO_WEBHOOK_SEGREDO', ambiente.MERCADO_PAGO_WEBHOOK_SEGREDO !== undefined);
      exigir('MERCADO_PAGO_APLICACAO_ID', ambiente.MERCADO_PAGO_APLICACAO_ID !== undefined);
    }

    // Spec 008 (ADR-011 do produto): o domínio das landings é isolado do app e da API; nenhum
    // dos dois pode ser o domínio base nem ficar debaixo dele (cookie e conteúdo separados).
    const base = ambiente.LANDING_DOMINIO_BASE;
    for (const campo of ['APP_URL', 'API_URL'] as const) {
      const host = new URL(ambiente[campo]).hostname.toLowerCase();
      exigir('LANDING_DOMINIO_BASE', host !== base && !host.endsWith(`.${base}`));
    }

    if (ambiente.NODE_ENV === 'production') {
      // Spec 009 (ADR-006): em produção o webhook nunca entrega para rede privada ou local.
      exigir('WEBHOOKS_PERMITIR_REDE_PRIVADA', !ambiente.WEBHOOKS_PERMITIR_REDE_PRIVADA);
      // Spec 008: landing só por HTTPS em produção.
      exigir('LANDING_URL_PROTOCOLO', ambiente.LANDING_URL_PROTOCOLO === 'https');
      // DP-16: produção não sobe com chave de exemplo, e-mail sem autenticação ou adaptador
      // simulado.
      exigir('CHAVE_MESTRA', ambiente.CHAVE_MESTRA !== CHAVE_MESTRA_LOCAL);
      // Spec 002: Turnstile de verdade, com checagem de hostname; Google só por HTTPS.
      exigir('TURNSTILE_SECRET_KEY', !SECRET_TURNSTILE_TESTE.test(ambiente.TURNSTILE_SECRET_KEY));
      exigir('TURNSTILE_VERIFICAR_HOSTNAME', ambiente.TURNSTILE_VERIFICAR_HOSTNAME);
      exigir('TURNSTILE_HOSTNAMES_PERMITIDOS', ambiente.TURNSTILE_HOSTNAMES_PERMITIDOS.length > 0);
      exigir(
        'GOOGLE_OAUTH_EMISSOR_URL',
        new URL(ambiente.GOOGLE_OAUTH_EMISSOR_URL).protocol === 'https:',
      );
      // ADR-001.26: SMTP em produção só autenticado (o Mailpit local não tem usuário nem
      // senha); a fábrica de e-mail exige TLS nesse caso.
      if (ambiente.EMAIL_ADAPTADOR === 'smtp') {
        exigir('SMTP_USUARIO', ambiente.SMTP_USUARIO !== undefined);
        exigir('SMTP_SENHA', ambiente.SMTP_SENHA !== undefined);
      }
      exigir('LOG_LEGIVEL', !ambiente.LOG_LEGIVEL);
      for (const [campo, valor] of Object.entries(ambiente)) {
        if (campo.endsWith('_ADAPTADOR')) {
          exigir(campo, valor !== 'simulado');
        }
      }
    }
  });

export type Ambiente = z.output<typeof esquemaAmbiente>;

/** Erro de configuração: cita só os nomes das variáveis, nunca os valores. */
export class ErroConfiguracao extends Error {
  override readonly name = 'ErroConfiguracao';

  constructor(readonly variaveis: readonly string[]) {
    super(
      `Configuracao invalida. Confira as variaveis de ambiente: ${variaveis.join(', ')}. ` +
        'Veja o .env.example e o README.',
    );
  }
}

/**
 * Valida o ambiente. Fora de produção aplica os padrões locais; em produção só os gerais,
 * então as variáveis obrigatórias precisam ser informadas (RF05, RF06 da spec 001).
 */
export function validarAmbiente(variaveis: Record<string, unknown>): Ambiente {
  const definidas = Object.fromEntries(
    Object.entries(variaveis).filter(([, valor]) => valor !== undefined && valor !== ''),
  );
  const producao = definidas['NODE_ENV'] === 'production';
  const entrada = {
    ...PADROES_GERAIS,
    ...(producao ? {} : PADROES_LOCAIS),
    ...definidas,
  };

  const resultado = esquemaAmbiente.safeParse(entrada);
  if (!resultado.success) {
    const nomes = [...new Set(resultado.error.issues.map((problema) => String(problema.path[0])))];
    throw new ErroConfiguracao(nomes.sort());
  }
  return resultado.data;
}
