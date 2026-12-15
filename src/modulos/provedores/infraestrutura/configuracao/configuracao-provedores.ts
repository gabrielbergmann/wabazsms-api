import { z } from 'zod';
import type { CapacidadesProvedor } from '../../aplicacao/portas/provedor-numeros.porta';
import { CATALOGO_PROVEDORES, type CodigoProvedor } from '../../dominio/codigo-provedor';

/** URL base HTTP(S); em produção só HTTPS é aceita (`validarConfiguracao`). */
const urlBase = (padrao: string) => z.url({ protocol: /^https?$/ }).default(padrao);

const segundos = (padrao: number) => z.number().int().min(1).max(86_400).default(padrao);

const tempos = (cancelamento: number, janela: number, intervalo: number) => ({
  cancelamentoMinimoSegundos: segundos(cancelamento),
  janelaMaximaSegundos: segundos(janela),
  intervaloConsultaSegundos: segundos(intervalo),
});

const percentual = (padrao: number) => z.number().int().min(0).max(100).default(padrao);
const limitePorMinuto = (padrao: number | null) =>
  z.number().int().min(1).max(100_000).nullable().default(padrao);
const formatoPrecos = (padrao: 'PRECO_QUANTIDADE' | 'CUSTO_CONTAGEM') =>
  z.enum(['PRECO_QUANTIDADE', 'CUSTO_CONTAGEM']).default(padrao);

export const esquemaSms24h = z.strictObject({
  urlBase: urlBase('https://api.sms24h.org/stubs/handler_api'),
  servico: z.string().min(1).default('wa'),
  pais: z.number().int().min(0).default(73),
  operadora: z.string().min(1).default('any'),
  formatoPrecos: formatoPrecos('PRECO_QUANTIDADE'),
  compraJson: z.boolean().default(false),
  enviaPrecoMaximo: z.boolean().default(false),
  estatisticaEntrega: z.boolean().default(false),
  // Custo do `setStatus 3` no sms24h não está documentado (guia): estimativa 0.
  custoNovoSmsPercentual: percentual(0),
  limiteConsultasPorMinuto: limitePorMinuto(null),
  ...tempos(120, 1200, 5),
});

export const esquemaSvn = z.strictObject({
  urlBase: urlBase('https://sms-verification-number.com/stubs/handler_api'),
  servico: z.string().min(1).default('wa'),
  pais: z.number().int().min(0).default(73),
  operadora: z.string().min(1).default('any'),
  // `lang` define a moeda da conta: só dólar (`en`) é aceito (guia do SVN).
  lang: z.literal('en').default('en'),
  formatoPrecos: formatoPrecos('CUSTO_CONTAGEM'),
  compraJson: z.boolean().default(true),
  // ADR-004: o preço de venda convertido vira `maxPrice` na compra.
  enviaPrecoMaximo: z.boolean().default(true),
  estatisticaEntrega: z.boolean().default(true),
  custoNovoSmsPercentual: percentual(10),
  limiteConsultasPorMinuto: limitePorMinuto(null),
  ...tempos(120, 1200, 5),
});

export const esquemaChipSms = z.strictObject({
  urlBase: urlBase('https://api.chipsms.com.br/api/ext'),
  servico: z.string().min(1).default('wa'),
  pais: z.number().int().min(0).default(73),
  limiteConsultasPorMinuto: limitePorMinuto(300),
  ...tempos(180, 1200, 15),
});

export const esquemaOnlineSim = z.strictObject({
  urlBase: urlBase('https://onlinesim.io/api'),
  // Conferidos em 14/12/2026 no `getNumbersStats` público: Brasil = 55, WhatsApp = `whatsapp`.
  servico: z.string().min(1).default('whatsapp'),
  pais: z.number().int().min(0).default(55),
  limiteConsultasPorMinuto: limitePorMinuto(200),
  ...tempos(300, 900, 10),
});

export const esquemaSimulado = z.strictObject({ ...tempos(30, 1200, 2) });

export type ConfiguracaoChipSms = z.output<typeof esquemaChipSms>;
export type ConfiguracaoOnlineSim = z.output<typeof esquemaOnlineSim>;

/** Forma comum do protocolo sms-activate (sms24h e SVN, ADR-002). */
export type ConfiguracaoSmsActivate = z.output<typeof esquemaSms24h> & { lang?: 'en' };

const ESQUEMAS: Readonly<Record<CodigoProvedor, z.ZodType<Record<string, unknown>>>> = {
  SMS24H: esquemaSms24h,
  SVN: esquemaSvn,
  CHIPSMS: esquemaChipSms,
  ONLINESIM: esquemaOnlineSim,
  SIMULADO: esquemaSimulado,
};

export type ResultadoConfiguracao =
  { valida: true; configuracao: Record<string, unknown> } | { valida: false; campos: string[] };

/**
 * Valida `provedores.configuracao` pelo esquema do protocolo (RF25), com os padrões da spec
 * 005. Chave desconhecida é recusada; em produção a URL base precisa ser HTTPS.
 */
export function validarConfiguracao(
  codigo: CodigoProvedor,
  bruta: Record<string, unknown>,
  producao: boolean,
): ResultadoConfiguracao {
  const resultado = ESQUEMAS[codigo].safeParse(bruta);
  if (!resultado.success) {
    const campos = resultado.error.issues.flatMap((problema) =>
      problema.code === 'unrecognized_keys'
        ? problema.keys
        : [problema.path.map(String).join('.') || 'configuracao'],
    );
    return { valida: false, campos: [...new Set(campos)].sort() };
  }
  const url = resultado.data['urlBase'];
  if (producao && typeof url === 'string' && !url.startsWith('https://')) {
    return { valida: false, campos: ['urlBase'] };
  }
  return { valida: true, configuracao: resultado.data };
}

const CAPACIDADES_FIXAS: Record<
  CodigoProvedor,
  Pick<CapacidadesProvedor, 'suportaNovoSms' | 'suportaPremium' | 'recebeWebhook'>
> = {
  SMS24H: { suportaNovoSms: true, suportaPremium: false, recebeWebhook: false },
  SVN: { suportaNovoSms: true, suportaPremium: false, recebeWebhook: false },
  CHIPSMS: { suportaNovoSms: false, suportaPremium: true, recebeWebhook: true },
  ONLINESIM: { suportaNovoSms: false, suportaPremium: false, recebeWebhook: true },
  SIMULADO: { suportaNovoSms: true, suportaPremium: true, recebeWebhook: false },
};

const esquemaCapacidades = z.object({
  cancelamentoMinimoSegundos: z.number(),
  janelaMaximaSegundos: z.number(),
  intervaloConsultaSegundos: z.number(),
  custoNovoSmsPercentual: z.number().default(0),
  limiteConsultasPorMinuto: z.number().nullable().default(null),
});

/**
 * Capacidades do provedor pela configuração (padrões aplicados). Configuração guardada que
 * deixou de valer cai nos padrões do protocolo, para o painel nunca quebrar.
 */
export function capacidadesDe(
  codigo: CodigoProvedor,
  bruta: Record<string, unknown>,
): CapacidadesProvedor {
  const esquema = ESQUEMAS[codigo];
  const lida = esquema.safeParse(bruta);
  const configuracao = esquemaCapacidades.parse(lida.success ? lida.data : esquema.parse({}));
  return {
    ...CAPACIDADES_FIXAS[codigo],
    ...configuracao,
    moeda: CATALOGO_PROVEDORES[codigo].moeda,
  };
}
