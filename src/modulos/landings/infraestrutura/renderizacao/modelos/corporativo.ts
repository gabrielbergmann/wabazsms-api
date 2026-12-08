import { type Html, html } from '../escape';
import {
  botaoWhatsapp,
  cabecalho,
  rodape,
  secaoContato,
  secaoServicos,
  secaoSobre,
} from '../partes';
import type { VisaoPagina } from '../visao-pagina';

/** Corporativo: cabeçalho tradicional e destaque em duas colunas (protótipo `classic`). */
export function modeloCorporativo(visao: VisaoPagina): Html {
  const [primeira] = visao.galeriaUrls;
  const visual =
    primeira === undefined
      ? html`<div class="lp-art" aria-hidden="true"><span>${visao.iniciais}</span></div>`
      : html`<img src="${primeira}" alt="Imagem de ${visao.nome}" />`;
  return html`${cabecalho(visao)}
    <main>
      <section class="lp-hero">
        <div class="lp-in lp-hero-grid">
          <div>
            ${visao.segmento === null ? '' : html`<span class="lp-eyebrow">${visao.segmento}</span>`}
            <h1>${visao.nome}</h1>
            ${visao.descricao === null ? '' : html`<p class="lp-lead">${visao.descricao}</p>`}
            <div class="lp-actions">
              ${botaoWhatsapp(visao)}<a class="lp-btn lp-ghost" href="#contato">Contato</a>
            </div>
          </div>
          <div class="lp-visual">${visual}</div>
        </div>
      </section>
      ${secaoSobre(visao)} ${secaoServicos(visao)} ${secaoContato(visao)}
    </main>
    ${rodape(visao)}`;
}
