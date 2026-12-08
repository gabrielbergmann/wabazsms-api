import type { LandingPublica } from '../../aplicacao/casos-de-uso/resolver-landing-publica.caso-de-uso';
import type { ModeloLanding } from '../../dominio/catalogo-visual';
import type { Html } from './escape';
import { folhaDeEstilo } from './estilo';
import { modeloCorporativo } from './modelos/corporativo';
import { modeloMinimalista } from './modelos/minimalista';
import { modeloModerno } from './modelos/moderno';
import { documento, paginaLegal } from './partes';
import { type VisaoPagina, visaoPagina } from './visao-pagina';

const MODELOS: Record<ModeloLanding, (visao: VisaoPagina) => Html> = {
  CORPORATIVO: modeloCorporativo,
  MODERNO: modeloModerno,
  MINIMALISTA: modeloMinimalista,
};

/** HTML da página genérica do RF28: não diz por que a landing não está disponível. */
export const PAGINA_INDISPONIVEL = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Página indisponível</title>
</head>
<body>
<main>
<h1>Página indisponível</h1>
<p>Esta página não está disponível no momento.</p>
</main>
</body>
</html>
`;

/**
 * Renderização no servidor (ADR-001): um arquivo por modelo, todo texto pelo escape único,
 * nenhum script. As funções recebem a landing já resolvida (pública ou prévia).
 */
export const RenderizadorLanding = {
  pagina(landing: LandingPublica, tokenPrevia?: string): string {
    const visao = visaoPagina(landing, tokenPrevia);
    return documento(
      visao,
      visao.nome === '' ? 'Página' : visao.nome,
      MODELOS[visao.modelo](visao),
    );
  },

  privacidade(landing: LandingPublica, tokenPrevia?: string): string {
    const visao = visaoPagina(landing, tokenPrevia);
    return paginaLegal(visao, 'Política de Privacidade', visao.politicaPrivacidade);
  },

  termos(landing: LandingPublica, tokenPrevia?: string): string {
    const visao = visaoPagina(landing, tokenPrevia);
    return paginaLegal(visao, 'Termos de Uso', visao.termosUso);
  },

  estilo(landing: LandingPublica): string {
    return folhaDeEstilo(landing.dados.identidadeVisual.corPrincipal);
  },
};
