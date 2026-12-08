import type { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import type { MudancaVencimento } from './landing.entidade';
import type { PrazoLanding } from './prazo-landing.valor';

export const TIPOS_PUBLICACAO_LANDING = ['PUBLICACAO', 'RENOVACAO'] as const;

export type TipoPublicacaoLanding = (typeof TIPOS_PUBLICACAO_LANDING)[number];

/**
 * Publicação ou renovação paga (RF13, RF18) com o preço cobrado. Registro financeiro imutável,
 * mantido depois que a landing é apagada (RNF-09). O id é a referência da cobrança na
 * carteira (`LANDING_PUBLICACAO`, ADR-006).
 */
export interface PublicacaoLanding {
  id: string;
  organizacaoId: string;
  landingId: string;
  tipo: TipoPublicacaoLanding;
  prazoHoras: PrazoLanding;
  preco: Dinheiro;
  venceEmAntes: Date | null;
  venceEmDepois: Date;
  /** Confirmação do aviso de que a landing não garante aprovação pela Meta (RF-LP-08). */
  cienteSemGarantiaEm: Date | null;
  criadoPorUsuarioId: string;
  criadoEm: Date;
}

export function novaPublicacao(entrada: {
  id: string;
  organizacaoId: string;
  landingId: string;
  tipo: TipoPublicacaoLanding;
  prazo: PrazoLanding;
  preco: Dinheiro;
  mudanca: MudancaVencimento;
  usuarioId: string;
  agora: Date;
}): PublicacaoLanding {
  return {
    id: entrada.id,
    organizacaoId: entrada.organizacaoId,
    landingId: entrada.landingId,
    tipo: entrada.tipo,
    prazoHoras: entrada.prazo,
    preco: entrada.preco,
    venceEmAntes: entrada.mudanca.venceEmAntes,
    venceEmDepois: entrada.mudanca.venceEmDepois,
    cienteSemGarantiaEm: entrada.tipo === 'PUBLICACAO' ? entrada.agora : null,
    criadoPorUsuarioId: entrada.usuarioId,
    criadoEm: entrada.agora,
  };
}
