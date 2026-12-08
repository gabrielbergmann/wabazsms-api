// Escape único do renderizador (RF26, ADR-001). Todo texto do cliente passa por aqui: o
// template `html` escapa qualquer valor que não seja `Html` (já escapado ou fixo no código).

/** Escapa para texto e para valor de atributo entre aspas (o `&` primeiro). */
export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

/** HTML confiável: só nasce do template `html` (ou de `Html.confiavel` com texto fixo). */
export class Html {
  private constructor(readonly conteudo: string) {}

  /** Para trechos fixos do código (nunca com texto do cliente). */
  static confiavel(conteudo: string): Html {
    return new Html(conteudo);
  }

  static readonly VAZIO = new Html('');

  toString(): string {
    return this.conteudo;
  }
}

/** Valor aceito no template: texto e número são escapados; `null`, `undefined` e `false` somem. */
export type ValorHtml = Html | string | number | null | undefined | false | readonly ValorHtml[];

function emHtml(valor: ValorHtml): string {
  if (valor instanceof Html) return valor.conteudo;
  if (valor === null || valor === undefined || valor === false) return '';
  if (Array.isArray(valor)) return (valor as readonly ValorHtml[]).map(emHtml).join('');
  return escaparHtml(String(valor));
}

/** Template de HTML com escape automático de cada valor interpolado. */
export function html(partes: TemplateStringsArray, ...valores: readonly ValorHtml[]): Html {
  const saida = partes.map(
    (parte, indice) => (indice === 0 ? '' : emHtml(valores[indice - 1])) + parte,
  );
  return Html.confiavel(saida.join(''));
}

/**
 * Texto multilinha em parágrafos: linha em branco separa parágrafos; quebra simples vira
 * `<br>`. Cada pedaço é escapado.
 */
export function paragrafos(texto: string | undefined): Html {
  if (texto === undefined) return Html.VAZIO;
  const blocos = texto
    .split(/\r?\n[ \t]*\r?\n/)
    .map((bloco) => bloco.trim())
    .filter((bloco) => bloco !== '');
  return html`${blocos.map((bloco) => {
    const linhas = bloco.split(/\r?\n/).map((linha) => escaparHtml(linha.trim()));
    return html`<p>${Html.confiavel(linhas.join('<br>'))}</p>`;
  })}`;
}
