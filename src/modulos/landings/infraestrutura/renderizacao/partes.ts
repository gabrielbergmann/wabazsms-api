import { Html, html, paragrafos } from './escape';
import type { VisaoPagina } from './visao-pagina';

// Pedaços comuns aos três modelos. Nenhum script, nenhum estilo inline (CSP do RF27); todo
// link externo com `rel="noopener noreferrer nofollow"` (RF26).

const REL_EXTERNO = 'noopener noreferrer nofollow';

/** Documento completo: `<head>` com a folha de estilo da própria landing. */
export function documento(visao: VisaoPagina, titulo: string, corpo: Html): string {
  const robots = visao.previa ? html`<meta name="robots" content="noindex, nofollow" />` : '';
  const classes = `lp lp-${visao.modelo.toLowerCase()} lp-s-${visao.estilo.toLowerCase()}`;
  return html`<!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="referrer" content="no-referrer" />
        ${robots}
        <title>${titulo}</title>
        <meta name="description" content="${visao.descricao ?? visao.nome}" />
        <link rel="stylesheet" href="${visao.caminhos.estilo}" />
      </head>
      <body class="${classes}">
        ${visao.previa ? html`<div class="lp-previa">Prévia: esta página ainda não está publicada neste estado.</div>` : ''}
        ${corpo}
      </body>
    </html> `.toString();
}

export function marca(visao: VisaoPagina): Html {
  const simbolo =
    visao.logoUrl === null
      ? html`<span class="lp-mono" aria-hidden="true">${visao.iniciais}</span>`
      : html`<img src="${visao.logoUrl}" alt="Logotipo de ${visao.nome}" />`;
  return html`<a class="lp-logo" href="${visao.caminhos.inicio}"
    >${simbolo}<strong>${visao.nome}</strong></a
  >`;
}

export function botaoWhatsapp(visao: VisaoPagina, classe = 'lp-btn'): Html {
  const whatsapp = visao.contato.whatsapp;
  if (whatsapp === null) return Html.VAZIO;
  return html`<a class="${classe}" href="${whatsapp.url}" rel="${REL_EXTERNO}" target="_blank"
    >Falar no WhatsApp</a
  >`;
}

export function cabecalho(visao: VisaoPagina): Html {
  return html`<header class="lp-h">
    <div class="lp-in lp-h-in">
      ${marca(visao)}
      <nav class="lp-nav" aria-label="Seções">
        <a href="${visao.caminhos.inicio}#sobre">Sobre</a>
        <a href="${visao.caminhos.inicio}#servicos">Serviços</a>
        <a href="${visao.caminhos.inicio}#contato">Contato</a>
      </nav>
      ${botaoWhatsapp(visao, 'lp-btn lp-cta-h')}
    </div>
  </header>`;
}

export function fatos(visao: VisaoPagina): Html {
  const itens: [string, string | number | null][] = [
    ['Segmento', visao.segmento],
    ['Fundação', visao.anoFundacao],
    ['Localização', visao.contato.cidadeUf],
    ['CNPJ', visao.cnpj],
  ];
  const presentes = itens.filter(([, valor]) => valor !== null);
  if (presentes.length === 0) return Html.VAZIO;
  return html`<div class="lp-facts">
    ${presentes.map(([rotulo, valor]) => html`<div><small>${rotulo}</small><b>${valor}</b></div>`)}
  </div>`;
}

export function secaoSobre(visao: VisaoPagina): Html {
  return html`<section class="lp-sec" id="sobre">
    <div class="lp-in lp-two">
      <div>
        <span class="lp-eyebrow">Sobre</span>
        <h2>Quem somos</h2>
      </div>
      <div class="lp-prose">${paragrafos(visao.sobre ?? undefined)}${fatos(visao)}</div>
    </div>
    ${galeria(visao)}
  </section>`;
}

export function galeria(visao: VisaoPagina): Html {
  if (visao.galeriaUrls.length === 0) return Html.VAZIO;
  return html`<div class="lp-in">
    <div class="lp-gallery">
      ${visao.galeriaUrls.map(
        (url, indice) => html`<img src="${url}" alt="Imagem ${indice + 1} de ${visao.nome}" />`,
      )}
    </div>
  </div>`;
}

export function secaoServicos(visao: VisaoPagina): Html {
  if (visao.servicos.length === 0) return Html.VAZIO;
  return html`<section class="lp-sec lp-alt" id="servicos">
    <div class="lp-in">
      <span class="lp-eyebrow">Serviços</span>
      <h2>O que fazemos</h2>
      <div class="lp-cards">
        ${visao.servicos.map(
          (servico, indice) =>
            html`<article class="lp-card">
              <span class="lp-num">${String(indice + 1).padStart(2, '0')}</span>
              <h3>${servico.titulo}</h3>
              ${paragrafos(servico.descricao)}
            </article>`,
        )}
      </div>
    </div>
  </section>`;
}

export function secaoContato(visao: VisaoPagina): Html {
  const { contato } = visao;
  const cartoes = [
    contato.whatsapp === null
      ? null
      : html`<div>
          <small>WhatsApp</small
          ><b
            ><a href="${contato.whatsapp.url}" rel="${REL_EXTERNO}" target="_blank"
              >${contato.whatsapp.texto}</a
            ></b
          >
        </div>`,
    contato.telefone === null
      ? null
      : html`<div>
          <small>Telefone</small
          ><b><a href="${contato.telefone.url}">${contato.telefone.texto}</a></b>
        </div>`,
    contato.email === null
      ? null
      : html`<div>
          <small>E-mail</small><b><a href="${contato.email.url}">${contato.email.texto}</a></b>
        </div>`,
    contato.horario === null
      ? null
      : html`<div><small>Atendimento</small><b>${contato.horario}</b></div>`,
  ];
  const endereco = [contato.endereco, contato.cidadeUf, contato.pais]
    .filter((parte) => parte !== null)
    .join(' · ');
  return html`<section class="lp-sec" id="contato">
    <div class="lp-in">
      <span class="lp-eyebrow">Contato</span>
      <h2>Fale com a gente</h2>
      <div class="lp-contacts">${cartoes}</div>
      ${endereco === '' ? '' : html`<p class="lp-addr">${endereco}</p>`}
    </div>
  </section>`;
}

export function rodape(visao: VisaoPagina): Html {
  const ano = new Date().getUTCFullYear();
  const identificacao = [visao.razaoSocial, visao.cnpj === null ? null : `CNPJ ${visao.cnpj}`]
    .filter((parte) => parte !== null)
    .join(' · ');
  return html`<footer class="lp-foot">
    <div class="lp-in">
      <div class="lp-foot-top">
        <div>${marca(visao)}${visao.descricao === null ? '' : html`<p>${visao.descricao}</p>`}</div>
        <div class="lp-foot-links">
          <a href="${visao.caminhos.privacidade}">Política de Privacidade</a>
          <a href="${visao.caminhos.termos}">Termos de Uso</a>
          ${visao.redes.map((rede) => html`<a href="${rede.url}" rel="${REL_EXTERNO}" target="_blank">${rede.rotulo}</a>`)}
        </div>
      </div>
      ${visao.informacoesAdicionais === null ? '' : html`<div class="lp-legal">${paragrafos(visao.informacoesAdicionais)}</div>`}
      <p class="lp-copy">
        © ${ano} ${visao.nome}${identificacao === '' ? '' : html` · ${identificacao}`}
      </p>
    </div>
  </footer>`;
}

/** `/privacidade` e `/termos`: mesmo cabeçalho e rodapé, texto em parágrafos. */
export function paginaLegal(visao: VisaoPagina, titulo: string, texto: string | null): string {
  const corpo = html`${cabecalho(visao)}
    <main class="lp-sec">
      <div class="lp-in lp-prose lp-doc">
        <h1>${titulo}</h1>
        ${texto === null ? html`<p>Texto ainda não informado.</p>` : paragrafos(texto)}
        <p><a href="${visao.caminhos.inicio}">Voltar para o início</a></p>
      </div>
    </main>
    ${rodape(visao)}`;
  return documento(visao, `${titulo} · ${visao.nome}`, corpo);
}
