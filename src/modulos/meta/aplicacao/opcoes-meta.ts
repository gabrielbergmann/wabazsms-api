import { MetaErros } from '../dominio/meta.erros';

export const OPCOES_META = Symbol('OPCOES_META');

/** Configuração da integração (variáveis `META_*`). Sem credenciais, `habilitado` é falso (RF02). */
export interface OpcoesMeta {
  habilitado: boolean;
  appId: string | null;
  configId: string | null;
  graphVersao: string;
  embeddedSignupVersao: string;
  tokenVerificacaoWebhook: string | null;
  sincronizacaoIntervaloMinimoMs: number;
  ativacaoTentativas: number;
  ativacaoPrazoMaximoMs: number;
}

/** Toda rota de Meta, menos a de configuração, responde 503 com a integração desativada. */
export function exigirMetaHabilitada(opcoes: OpcoesMeta): void {
  if (!opcoes.habilitado) throw MetaErros.integracaoDesativada();
}
