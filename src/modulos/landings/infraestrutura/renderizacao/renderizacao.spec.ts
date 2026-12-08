import { describe, expect, it } from '@jest/globals';
import { dadosCompletos } from '../../../../../test/falsos/landings';
import type { LandingPublica } from '../../aplicacao/casos-de-uso/resolver-landing-publica.caso-de-uso';
import type { DadosLanding, IdentidadeVisualLanding } from '../../dominio/dados-landing';
import { escaparHtml, Html, html, paragrafos } from './escape';
import { folhaDeEstilo } from './estilo';
import { linkEmail, linksRedes, linkTelefone, linkWhatsapp, telefoneLegivel } from './links';
import { PAGINA_INDISPONIVEL, RenderizadorLanding } from './renderizador-landing';
import { visaoPagina } from './visao-pagina';

const LANDING_ID = '0193a3f2-0000-7000-8000-00000000b001';
const LOGO_ID = '0193a3f2-0000-7000-8000-00000000c001';
const FOTO_ID = '0193a3f2-0000-7000-8000-00000000c002';
const SEM_ARQUIVO_ID = '0193a3f2-0000-7000-8000-00000000c003';
const TOKEN = 'A'.repeat(43);

function landingPublica(
  mudar: (dados: DadosLanding) => void = () => undefined,
  previa = false,
): LandingPublica {
  const dados = dadosCompletos();
  mudar(dados);
  return { landingId: LANDING_ID, slug: 'atlas', dados, imagemIds: new Set(), previa };
}

function comVisual(mudancas: Partial<IdentidadeVisualLanding>) {
  return (dados: DadosLanding) => {
    dados.identidadeVisual = { ...dados.identidadeVisual, ...mudancas };
  };
}

describe('escape único (RF26)', () => {
  it('escapa os seis caracteres perigosos, com o & primeiro', () => {
    expect(escaparHtml(`<a href="x" title='y'>&amp;\`</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;amp;&#96;&lt;/a&gt;',
    );
    expect(escaparHtml('texto comum')).toBe('texto comum');
  });

  it('o template escapa texto e número e mantém só o Html confiável', () => {
    const confiavel = Html.confiavel('<b>fixo</b>');
    const saida = html`<p>${'<script>'}${42}${confiavel}${null}${undefined}${false}</p>`;
    expect(saida).toBeInstanceOf(Html);
    expect(saida.toString()).toBe('<p>&lt;script&gt;42<b>fixo</b></p>');
    expect(String(Html.VAZIO)).toBe('');
  });

  it('listas (inclusive aninhadas) são concatenadas com cada item escapado', () => {
    const itens = ['<a>', [html`<li>ok</li>`, '"b"'], null];
    expect(html`${itens}`.conteudo).toBe('&lt;a&gt;<li>ok</li>&quot;b&quot;');
  });

  it('template sem valores devolve o texto fixo', () => {
    expect(html`<hr />`.conteudo).toBe('<hr />');
  });

  it('parágrafos: linha em branco separa, quebra simples vira <br>, tudo escapado', () => {
    expect(paragrafos(undefined)).toBe(Html.VAZIO);
    const saida = paragrafos('  Linha <1>\r\nlinha 2 \n \n\n\r\nOutro "parágrafo"\n\n  \n');
    expect(saida.conteudo).toBe(
      '<p>Linha &lt;1&gt;<br>linha 2</p><p>Outro &quot;parágrafo&quot;</p>',
    );
    expect(paragrafos('\n\n').conteudo).toBe('');
  });
});

describe('links da página (RF26)', () => {
  it('WhatsApp e telefone só com 10 a 13 dígitos', () => {
    expect(linkWhatsapp('5511988427310')).toBe('https://wa.me/5511988427310');
    expect(linkWhatsapp('55119884')).toBeNull();
    expect(linkWhatsapp(undefined)).toBeNull();
    expect(linkTelefone('551130000000')).toBe('tel:+551130000000');
    expect(linkTelefone('javascript:alert(1)')).toBeNull();
    expect(linkTelefone(undefined)).toBeNull();
  });

  it('e-mail sem aspas, espaços ou sinais de tag', () => {
    expect(linkEmail('contato@atlas.com.br')).toBe('mailto:contato@atlas.com.br');
    expect(linkEmail('a"b@c.com')).toBeNull();
    expect(linkEmail('<a@b.com>')).toBeNull();
    expect(linkEmail(undefined)).toBeNull();
  });

  it('telefone legível para o Brasil e com DDI para os demais', () => {
    expect(telefoneLegivel('5511988427310')).toBe('+55 (11) 98842-7310');
    expect(telefoneLegivel('551130001234')).toBe('+55 (11) 3000-1234');
    expect(telefoneLegivel('14155550123')).toBe('+14155550123');
  });

  it('redes válidas na ordem do formulário; inválidas e site não https somem', () => {
    expect(linksRedes({})).toEqual([]);
    expect(
      linksRedes({
        redesSociais: {
          instagram: 'atlas.digital',
          facebook: 'atlas-digital',
          linkedin: 'atlas',
          site: 'https://atlas.com.br/sobre',
        },
      }),
    ).toEqual([
      { rotulo: 'Instagram', url: 'https://instagram.com/atlas.digital' },
      { rotulo: 'Facebook', url: 'https://facebook.com/atlas-digital' },
      { rotulo: 'LinkedIn', url: 'https://www.linkedin.com/company/atlas' },
      { rotulo: 'Site', url: 'https://atlas.com.br/sobre' },
    ]);
    expect(
      linksRedes({
        redesSociais: {
          instagram: 'a/b',
          facebook: 'x"y',
          linkedin: 'a b',
          site: 'javascript:alert(1)',
        },
      }),
    ).toEqual([]);
    expect(linksRedes({ redesSociais: { site: 'http://atlas.com.br' } })).toEqual([]);
  });
});

describe('visão da página', () => {
  it('imagem só se existir na landing; prévia leva o token para os caminhos internos', () => {
    const landing = landingPublica(
      comVisual({ logoImagemId: LOGO_ID, galeriaImagemIds: [FOTO_ID, SEM_ARQUIVO_ID] }),
      true,
    );
    const visao = visaoPagina({ ...landing, imagemIds: new Set([LOGO_ID, FOTO_ID]) }, TOKEN);
    const sufixo = `?previa=${TOKEN}`;
    expect(visao.logoUrl).toBe(`/imagens/${LOGO_ID}.webp${sufixo}`);
    expect(visao.galeriaUrls).toEqual([`/imagens/${FOTO_ID}.webp${sufixo}`]);
    expect(visao.caminhos).toEqual({
      inicio: `/${sufixo}`,
      privacidade: `/privacidade${sufixo}`,
      termos: `/termos${sufixo}`,
      estilo: `/estilo.css${sufixo}`,
    });
  });

  it('sem prévia, o token é ignorado; logotipo sem arquivo some', () => {
    const visao = visaoPagina(landingPublica(comVisual({ logoImagemId: LOGO_ID })), TOKEN);
    expect(visao.logoUrl).toBeNull();
    expect(visao.caminhos.inicio).toBe('/');
  });

  it('enum ou cor fora do catálogo voltam ao padrão (defesa em profundidade)', () => {
    const visao = visaoPagina(
      landingPublica(
        comVisual({
          modelo: 'OUTRO' as never,
          estilo: 'NEON' as never,
          corPrincipal: 'red;}body{display:none',
        }),
      ),
    );
    expect(visao.modelo).toBe('CORPORATIVO');
    expect(visao.estilo).toBe('CLARO');
    expect(visao.cor).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('formata CNPJ, cidade/UF e iniciais', () => {
    const completa = visaoPagina(
      landingPublica((dados) => {
        dados.empresa.cnpj = '11222333000181';
        dados.empresa.nomeEmpresa = '  Atlas   comunicação digital ';
      }),
    );
    expect(completa.cnpj).toBe('11.222.333/0001-81');
    expect(completa.contato.cidadeUf).toBe('São Paulo / SP');
    expect(completa.iniciais).toBe('AC');

    const soUf = visaoPagina(
      landingPublica((dados) => {
        dados.contato = { uf: 'RJ', telefone: '551130001234', email: 'x@y' };
        dados.empresa = { nomeEmpresa: '!!! ???' };
      }),
    );
    expect(soUf.contato.cidadeUf).toBe('RJ');
    expect(soUf.contato.whatsapp).toBeNull();
    expect(soUf.contato.telefone).toEqual({
      url: 'tel:+551130001234',
      texto: '+55 (11) 3000-1234',
    });
    expect(soUf.contato.email).toEqual({ url: 'mailto:x@y', texto: 'x@y' });
    expect(soUf.iniciais).toBe('•');
    expect(soUf.cnpj).toBeNull();

    const soCidade = visaoPagina(
      landingPublica((dados) => {
        dados.contato = { cidade: 'Recife', whatsapp: '12', email: 'invalido' };
        dados.empresa = { cnpj: '123' };
      }),
    );
    expect(soCidade.contato.cidadeUf).toBe('Recife');
    expect(soCidade.contato.whatsapp).toBeNull();
    expect(soCidade.contato.email).toBeNull();
    expect(soCidade.cnpj).toBeNull();
    expect(soCidade.nome).toBe('');

    const semLocal = visaoPagina(landingPublica((dados) => (dados.contato = {})));
    expect(semLocal.contato.cidadeUf).toBeNull();
  });
});

describe('RenderizadorLanding (RF25, RF26)', () => {
  const ATAQUE = `<script>alert(1)</script>"><img src=x onerror=alert(2)>`;

  function comAtaque(dados: DadosLanding): void {
    dados.empresa = {
      nomeEmpresa: ATAQUE,
      razaoSocial: ATAQUE,
      segmento: ATAQUE,
      descricao: ATAQUE,
      cnpj: '11222333000181',
      anoFundacao: 2015,
    };
    dados.institucional = {
      sobre: `${ATAQUE}\n\nSegundo`,
      servicos: [{ titulo: ATAQUE, descricao: ATAQUE }],
    };
    dados.contato = {
      ...dados.contato,
      telefone: '551130001234',
      horarioAtendimento: ATAQUE,
      pais: 'Brasil',
      redesSociais: { instagram: 'atlas', site: 'javascript:alert(3)' },
    };
    dados.legal = {
      politicaPrivacidade: ATAQUE,
      termosUso: ATAQUE,
      informacoesAdicionais: ATAQUE,
    };
  }

  it.each(['CORPORATIVO', 'MODERNO', 'MINIMALISTA'] as const)(
    'modelo %s: todo texto escapado, nenhum script, nenhum estilo inline',
    (modelo) => {
      const landing = landingPublica((dados) => {
        comAtaque(dados);
        dados.identidadeVisual.modelo = modelo;
      });
      const paginas = [
        RenderizadorLanding.pagina(landing),
        RenderizadorLanding.privacidade(landing),
        RenderizadorLanding.termos(landing),
      ];
      for (const pagina of paginas) {
        expect(pagina.startsWith('<!doctype html>')).toBe(true);
        expect(pagina).not.toMatch(/<script/i);
        expect(pagina).not.toMatch(/<img src=x/i);
        // Nenhum atributo `on*` ou `style` numa tag de verdade: fora os valores entre aspas
        // (a aspa do cliente vira `&quot;`), o texto escapado não abre tag nem atributo.
        const tags = pagina.replace(/"[^"]*"/g, '""');
        expect(tags).not.toMatch(/<[^>]*\son\w+=/i);
        expect(tags).not.toMatch(/<[^>]*\sstyle=/i);
        expect(pagina).not.toContain('javascript:');
        expect(pagina).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&gt;');
        expect(pagina).toContain('<link rel="stylesheet" href="/estilo.css" />');
        expect(pagina).not.toContain('noindex');
      }
      expect(paginas[0]).toContain(`lp-${modelo.toLowerCase()}`);
      expect(paginas[0]).toContain('href="https://instagram.com/atlas"');
      expect(paginas[0]).toContain('rel="noopener noreferrer nofollow"');
    },
  );

  it('moderno com indicadores e corporativo com foto em destaque', () => {
    const moderno = RenderizadorLanding.pagina(
      landingPublica((dados) => {
        dados.identidadeVisual.modelo = 'MODERNO';
        dados.empresa.anoFundacao = 2015;
      }),
    );
    expect(moderno).toContain('lp-stats');
    expect(moderno).toContain('2015');

    const semIndicadores = RenderizadorLanding.pagina(
      landingPublica((dados) => {
        dados.identidadeVisual.modelo = 'MODERNO';
        dados.contato = {};
        dados.institucional = { servicos: [] };
      }),
    );
    expect(semIndicadores).not.toContain('lp-stats');
    expect(semIndicadores).not.toContain('id="servicos"');

    const comFoto = RenderizadorLanding.pagina({
      ...landingPublica(comVisual({ logoImagemId: LOGO_ID, galeriaImagemIds: [FOTO_ID] })),
      imagemIds: new Set([LOGO_ID, FOTO_ID]),
    });
    expect(comFoto).toContain(`<img src="/imagens/${FOTO_ID}.webp" alt="Imagem de`);
    expect(comFoto).toContain(`<img src="/imagens/${LOGO_ID}.webp" alt="Logotipo de`);
    expect(comFoto).toContain('lp-gallery');
  });

  it.each(['CORPORATIVO', 'MODERNO', 'MINIMALISTA'] as const)(
    'página mínima no modelo %s: sem nome, sem contato e sem textos legais',
    (modelo) => {
      const vazia = landingPublica((dados) => {
        dados.identidadeVisual.modelo = modelo;
        dados.empresa = {};
        dados.contato = {};
        dados.institucional = { servicos: [] };
        dados.legal = {};
      });
      const pagina = RenderizadorLanding.pagina(vazia);
      expect(pagina).toContain('<title>Página</title>');
      expect(pagina).not.toContain('Falar no WhatsApp');
      expect(pagina).not.toContain('lp-facts');
      expect(RenderizadorLanding.privacidade(vazia)).toContain('Texto ainda não informado.');
      expect(RenderizadorLanding.termos(vazia)).toContain('<title>Termos de Uso · </title>');
    },
  );

  it('prévia: noindex, faixa de prévia e token nos links internos (RF29)', () => {
    const pagina = RenderizadorLanding.pagina(landingPublica(undefined, true), TOKEN);
    expect(pagina).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(pagina).toContain('class="lp-previa"');
    expect(pagina).toContain(`href="/estilo.css?previa=${TOKEN}"`);
    expect(pagina).toContain(`href="/privacidade?previa=${TOKEN}"`);
  });

  it('estilo: só a cor validada entra no CSS', () => {
    const landing = landingPublica(comVisual({ corPrincipal: '#1a7f5a' }));
    expect(RenderizadorLanding.estilo(landing)).toContain('.lp{--a:#1a7f5a}');
    const invalida = folhaDeEstilo('red;}*{background:url(//x)}');
    expect(invalida).not.toContain('url(//x)');
    expect(invalida).toMatch(/^\.lp\{--a:#[0-9a-f]{6}\}/);
  });

  it('página genérica não tem estilo nem script e não diz o motivo (RF28)', () => {
    expect(PAGINA_INDISPONIVEL).toContain('Página indisponível');
    expect(PAGINA_INDISPONIVEL).not.toMatch(/<script|<link|style/i);
  });
});
