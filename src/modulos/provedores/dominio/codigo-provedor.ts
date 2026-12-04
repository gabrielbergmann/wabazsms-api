import type { Moeda } from '../../../compartilhado/dominio/dinheiro';

/** Fornecedores de números conhecidos (spec 005). `SIMULADO` só existe fora de produção (DP-16). */
export const CODIGOS_PROVEDOR = ['SMS24H', 'SVN', 'CHIPSMS', 'ONLINESIM', 'SIMULADO'] as const;

export type CodigoProvedor = (typeof CODIGOS_PROVEDOR)[number];

export interface DescricaoProvedor {
  nome: string;
  moeda: Moeda;
  /** Prioridade da linha criada sem configuração (1 = primeiro no desempate). */
  prioridadeInicial: number;
}

/** Catálogo fixo: nome exibido no painel e moeda em que o fornecedor cobra. */
export const CATALOGO_PROVEDORES: Readonly<Record<CodigoProvedor, DescricaoProvedor>> = {
  SMS24H: { nome: 'sms24h', moeda: 'BRL', prioridadeInicial: 10 },
  SVN: { nome: 'SMS Verification Number', moeda: 'USD', prioridadeInicial: 20 },
  CHIPSMS: { nome: 'ChipSMS', moeda: 'BRL', prioridadeInicial: 30 },
  ONLINESIM: { nome: 'OnlineSim', moeda: 'USD', prioridadeInicial: 40 },
  SIMULADO: { nome: 'Simulado (local)', moeda: 'BRL', prioridadeInicial: 1 },
};

export function ehCodigoProvedor(valor: string): valor is CodigoProvedor {
  return (CODIGOS_PROVEDOR as readonly string[]).includes(valor);
}

/** Nível do pedido que define a estratégia de roteamento (DP-02). */
export const NIVEIS = ['BRONZE', 'SILVER', 'GOLD'] as const;

export type Nivel = (typeof NIVEIS)[number];
