import type { LandingPublica } from '../../aplicacao/casos-de-uso/resolver-landing-publica.caso-de-uso';
import {
  CORES_SUGERIDAS,
  ESTILOS_LANDING,
  type EstiloLanding,
  MODELOS_LANDING,
  type ModeloLanding,
} from '../../dominio/catalogo-visual';
import { corCanonica, ehCorHex } from '../../dominio/cor-hex.valor';
import type { ServicoLanding } from '../../dominio/dados-landing';
import {
  type LinkExterno,
  linkEmail,
  linkTelefone,
  linksRedes,
  linkWhatsapp,
  telefoneLegivel,
} from './links';

/** Contato pronto para o HTML (links já montados e conferidos). */
export interface ContatoPagina {
  whatsapp: { url: string; texto: string } | null;
  telefone: { url: string; texto: string } | null;
  email: { url: string; texto: string } | null;
  endereco: string | null;
  cidadeUf: string | null;
  pais: string | null;
  horario: string | null;
}

/** Tudo que os modelos usam, com o texto ainda cru (os modelos escapam via `html`). */
export interface VisaoPagina {
  previa: boolean;
  modelo: ModeloLanding;
  estilo: EstiloLanding;
  cor: string;
  nome: string;
  iniciais: string;
  segmento: string | null;
  razaoSocial: string | null;
  cnpj: string | null;
  anoFundacao: number | null;
  descricao: string | null;
  sobre: string | null;
  servicos: ServicoLanding[];
  contato: ContatoPagina;
  redes: LinkExterno[];
  logoUrl: string | null;
  galeriaUrls: string[];
  politicaPrivacidade: string | null;
  termosUso: string | null;
  informacoesAdicionais: string | null;
  /** Caminhos internos já com o token da prévia, se houver (RF29). */
  caminhos: { inicio: string; privacidade: string; termos: string; estilo: string };
}

const texto = (valor: string | undefined): string | null => {
  const limpo = valor?.trim();
  return limpo === undefined || limpo === '' ? null : limpo;
};

function iniciaisDe(nome: string): string {
  const letras = nome
    .split(/\s+/)
    .map((palavra) => /[\p{L}\p{N}]/u.exec(palavra)?.[0])
    .filter((letra) => letra !== undefined)
    .slice(0, 2);
  return letras.join('').toUpperCase() || '•';
}

function cnpjLegivel(cnpj: string | undefined): string | null {
  const partes = cnpj === undefined ? null : /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/.exec(cnpj);
  if (partes === null) return null;
  const [, a, b, c, d, e] = partes;
  return `${String(a)}.${String(b)}.${String(c)}/${String(d)}-${String(e)}`;
}

/** Monta a visão da página a partir da landing resolvida (pública ou prévia). */
export function visaoPagina(landing: LandingPublica, tokenPrevia?: string): VisaoPagina {
  const { empresa, contato, institucional, legal, identidadeVisual } = landing.dados;
  const sufixo =
    landing.previa && tokenPrevia !== undefined ? `?previa=${encodeURIComponent(tokenPrevia)}` : '';
  const imagem = (id: string | null): string | null =>
    id !== null && landing.imagemIds.has(id) ? `/imagens/${id}.webp${sufixo}` : null;
  const nome = texto(empresa.nomeEmpresa) ?? '';
  const cidade = texto(contato.cidade);
  const uf = texto(contato.uf);
  const whatsapp = linkWhatsapp(contato.whatsapp);
  const telefone = linkTelefone(contato.telefone);
  const email = linkEmail(contato.email);
  return {
    previa: landing.previa,
    modelo: (MODELOS_LANDING as readonly string[]).includes(identidadeVisual.modelo)
      ? identidadeVisual.modelo
      : 'CORPORATIVO',
    estilo: (ESTILOS_LANDING as readonly string[]).includes(identidadeVisual.estilo)
      ? identidadeVisual.estilo
      : 'CLARO',
    cor: ehCorHex(identidadeVisual.corPrincipal)
      ? corCanonica(identidadeVisual.corPrincipal)
      : CORES_SUGERIDAS[0],
    nome,
    iniciais: iniciaisDe(nome),
    segmento: texto(empresa.segmento),
    razaoSocial: texto(empresa.razaoSocial),
    cnpj: cnpjLegivel(empresa.cnpj),
    anoFundacao: empresa.anoFundacao ?? null,
    descricao: texto(empresa.descricao),
    sobre: texto(institucional.sobre),
    servicos: institucional.servicos,
    contato: {
      whatsapp:
        whatsapp === null || contato.whatsapp === undefined
          ? null
          : { url: whatsapp, texto: telefoneLegivel(contato.whatsapp) },
      telefone:
        telefone === null || contato.telefone === undefined
          ? null
          : { url: telefone, texto: telefoneLegivel(contato.telefone) },
      email:
        email === null || contato.email === undefined ? null : { url: email, texto: contato.email },
      endereco: texto(contato.endereco),
      cidadeUf: cidade === null ? uf : uf === null ? cidade : `${cidade} / ${uf}`,
      pais: texto(contato.pais),
      horario: texto(contato.horarioAtendimento),
    },
    redes: linksRedes(contato),
    logoUrl: imagem(identidadeVisual.logoImagemId),
    galeriaUrls: identidadeVisual.galeriaImagemIds
      .map(imagem)
      .filter((url): url is string => url !== null),
    politicaPrivacidade: texto(legal.politicaPrivacidade),
    termosUso: texto(legal.termosUso),
    informacoesAdicionais: texto(legal.informacoesAdicionais),
    caminhos: {
      inicio: `/${sufixo}`,
      privacidade: `/privacidade${sufixo}`,
      termos: `/termos${sufixo}`,
      estilo: `/estilo.css${sufixo}`,
    },
  };
}
