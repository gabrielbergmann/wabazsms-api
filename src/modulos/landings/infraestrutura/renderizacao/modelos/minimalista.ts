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

/** Minimalista: tipografia grande, muito respiro e linhas finas (protótipo `minimal`). */
export function modeloMinimalista(visao: VisaoPagina): Html {
  return html`${cabecalho(visao)}
    <main>
      <section class="lp-hero">
        <div class="lp-in">
          ${visao.segmento === null ? '' : html`<span class="lp-eyebrow">${visao.segmento}</span>`}
          <h1>${visao.nome}</h1>
          ${visao.descricao === null ? '' : html`<p class="lp-lead">${visao.descricao}</p>`}
          <div class="lp-actions">
            ${botaoWhatsapp(visao)}<a class="lp-btn lp-ghost" href="#contato">Contato</a>
          </div>
        </div>
      </section>
      ${secaoSobre(visao)} ${secaoServicos(visao)} ${secaoContato(visao)}
    </main>
    ${rodape(visao)}`;
}
