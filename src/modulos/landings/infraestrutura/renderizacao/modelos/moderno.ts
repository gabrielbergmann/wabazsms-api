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

/** Moderno: destaque em cor cheia com indicadores da empresa (protótipo `modern`). */
export function modeloModerno(visao: VisaoPagina): Html {
  const indicadores: [string, string | number | null][] = [
    ['Desde', visao.anoFundacao],
    ['Serviços', visao.servicos.length > 0 ? visao.servicos.length : null],
    ['Onde', visao.contato.cidadeUf],
    ['Atendimento', visao.contato.horario],
  ];
  const presentes = indicadores.filter(([, valor]) => valor !== null);
  return html`${cabecalho(visao)}
    <main>
      <section class="lp-hero">
        <div class="lp-in">
          ${visao.segmento === null ? '' : html`<span class="lp-eyebrow">${visao.segmento}</span>`}
          <h1>${visao.nome}</h1>
          ${visao.descricao === null ? '' : html`<p class="lp-lead">${visao.descricao}</p>`}
          <div class="lp-actions">
            ${botaoWhatsapp(visao)}<a class="lp-btn lp-ghost" href="#servicos">Serviços</a>
          </div>
          ${
            presentes.length === 0
              ? ''
              : html`<div class="lp-stats">
                  ${presentes.map(
                    ([rotulo, valor]) => html`<div><small>${rotulo}</small><b>${valor}</b></div>`,
                  )}
                </div>`
          }
        </div>
      </section>
      ${secaoSobre(visao)} ${secaoServicos(visao)} ${secaoContato(visao)}
    </main>
    ${rodape(visao)}`;
}
