export const OPCOES_LANDINGS = Symbol('OPCOES_LANDINGS');

/** Variáveis `LANDING_*` e `IMAGEM_*` da spec 008 (seção Variáveis de ambiente). */
export interface OpcoesLandings {
  /** Domínio base das landings (`lp.cronn.dev`; local `lp.localhost`). */
  dominioBase: string;
  protocolo: 'http' | 'https';
  /** Porta no endereço público (só local); `undefined` = porta padrão do protocolo. */
  porta: number | undefined;
  previaValidadeSegundos: number;
  avisoAntecedenciaMs: number;
  renovacaoJanelaDias: number;
  retencaoDias: number;
  maximoPorOrganizacao: number;
  imagemTamanhoMaximoBytes: number;
  imagemDimensaoMaximaPixels: number;
}

/** Endereço público da landing: `<protocolo>://<slug>.<dominio>[:porta]<caminho>`. */
export function urlLanding(opcoes: OpcoesLandings, slug: string, caminho = ''): string {
  const porta = opcoes.porta === undefined ? '' : `:${String(opcoes.porta)}`;
  return `${opcoes.protocolo}://${slug}.${opcoes.dominioBase}${porta}${caminho}`;
}
