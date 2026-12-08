import type { CampoInvalido } from '../../../compartilhado/dominio/erro-dominio';
import { COR_INICIAL, type EstiloLanding, type ModeloLanding } from './catalogo-visual';

// Conteúdo do formulário em etapas (RF02, RF03; ADR-004). Os textos chegam já validados pelo
// esquema estrito da borda (tamanhos, formatos, sem caractere de controle) e são texto puro:
// só o renderizador os transforma em HTML, sempre escapando.

export interface EmpresaLanding {
  nomeEmpresa?: string | undefined;
  razaoSocial?: string | undefined;
  segmento?: string | undefined;
  /** 14 dígitos com dígitos verificadores conferidos (DP-10: sem consulta à Receita). */
  cnpj?: string | undefined;
  anoFundacao?: number | undefined;
  descricao?: string | undefined;
}

export interface RedesSociaisLanding {
  instagram?: string | undefined;
  facebook?: string | undefined;
  linkedin?: string | undefined;
  /** URL `https:` sem credenciais. */
  site?: string | undefined;
}

export interface ContatoLanding {
  /** Só dígitos, com DDI e DDD (10 a 13). */
  telefone?: string | undefined;
  whatsapp?: string | undefined;
  email?: string | undefined;
  endereco?: string | undefined;
  cidade?: string | undefined;
  uf?: string | undefined;
  pais?: string | undefined;
  horarioAtendimento?: string | undefined;
  redesSociais?: RedesSociaisLanding | undefined;
}

export interface ServicoLanding {
  titulo: string;
  descricao?: string | undefined;
}

export interface InstitucionalLanding {
  sobre?: string | undefined;
  servicos: ServicoLanding[];
}

export interface LegalLanding {
  politicaPrivacidade?: string | undefined;
  termosUso?: string | undefined;
  informacoesAdicionais?: string | undefined;
}

export interface IdentidadeVisualLanding {
  modelo: ModeloLanding;
  /** `#RRGGBB` validada. */
  corPrincipal: string;
  estilo: EstiloLanding;
  logoImagemId: string | null;
  galeriaImagemIds: string[];
}

export interface DadosLanding {
  empresa: EmpresaLanding;
  contato: ContatoLanding;
  institucional: InstitucionalLanding;
  legal: LegalLanding;
  identidadeVisual: IdentidadeVisualLanding;
}

/** Seções enviadas num `PATCH`: cada seção presente substitui a atual inteira (RF03). */
export type SecoesLanding = { [Secao in keyof DadosLanding]?: DadosLanding[Secao] | undefined };

/** Versão do formato de `dados` gravada junto do `jsonb` (ADR-004). */
export const VERSAO_DADOS_LANDING = 1;

/** Máximo de imagens de galeria por landing (RF10); o logotipo é um só e é substituído. */
export const MAXIMO_IMAGENS_GALERIA = 6;

export const PAIS_PADRAO = 'Brasil';
export const HORARIO_PADRAO = 'Segunda a sexta, das 9h às 18h';

/** Identidade visual inicial: primeiro modelo, primeira cor da paleta e estilo claro. */
export function identidadeVisualInicial(): IdentidadeVisualLanding {
  return {
    modelo: 'CORPORATIVO',
    corPrincipal: COR_INICIAL,
    estilo: 'CLARO',
    logoImagemId: null,
    galeriaImagemIds: [],
  };
}

/** Conteúdo de uma landing nova, com os padrões do protótipo (país e horário). */
export function dadosIniciais(): DadosLanding {
  return {
    empresa: {},
    contato: { pais: PAIS_PADRAO, horarioAtendimento: HORARIO_PADRAO },
    institucional: { servicos: [] },
    legal: {},
    identidadeVisual: identidadeVisualInicial(),
  };
}

/** Conteúdo de uma landing apagada (RF22): nada do cliente fica guardado. */
export function dadosApagados(): DadosLanding {
  return {
    empresa: {},
    contato: {},
    institucional: { servicos: [] },
    legal: {},
    identidadeVisual: identidadeVisualInicial(),
  };
}

/** Substitui só as seções enviadas (RF03). */
export function aplicarSecoes(atual: DadosLanding, secoes: SecoesLanding): DadosLanding {
  return {
    empresa: secoes.empresa ?? atual.empresa,
    contato: secoes.contato ?? atual.contato,
    institucional: secoes.institucional ?? atual.institucional,
    legal: secoes.legal ?? atual.legal,
    identidadeVisual: secoes.identidadeVisual ?? atual.identidadeVisual,
  };
}

/** Ids de imagem citados pela identidade visual (logotipo e galeria). */
export function imagensCitadas(identidade: IdentidadeVisualLanding): string[] {
  return [
    ...(identidade.logoImagemId === null ? [] : [identidade.logoImagemId]),
    ...identidade.galeriaImagemIds,
  ];
}

const preenchido = (texto: string | undefined): boolean =>
  texto !== undefined && texto.trim() !== '';

const OBRIGATORIOS: readonly {
  campo: string;
  mensagem: string;
  presente: (dados: DadosLanding) => boolean;
}[] = [
  {
    campo: 'empresa.nomeEmpresa',
    mensagem: 'Informe o nome da empresa.',
    presente: (dados) => preenchido(dados.empresa.nomeEmpresa),
  },
  {
    campo: 'empresa.descricao',
    mensagem: 'Escreva uma descrição curta da empresa.',
    presente: (dados) => preenchido(dados.empresa.descricao),
  },
  {
    campo: 'contato.email',
    mensagem: 'Informe o e-mail de contato.',
    presente: (dados) => preenchido(dados.contato.email),
  },
  {
    campo: 'contato.whatsapp',
    mensagem: 'Informe o WhatsApp ou o telefone de contato.',
    presente: (dados) => preenchido(dados.contato.whatsapp) || preenchido(dados.contato.telefone),
  },
  {
    campo: 'contato.endereco',
    mensagem: 'Informe o endereço.',
    presente: (dados) => preenchido(dados.contato.endereco),
  },
  {
    campo: 'contato.cidade',
    mensagem: 'Informe a cidade.',
    presente: (dados) => preenchido(dados.contato.cidade),
  },
  {
    campo: 'contato.uf',
    mensagem: 'Informe o estado (UF).',
    presente: (dados) => preenchido(dados.contato.uf),
  },
  {
    campo: 'institucional.sobre',
    mensagem: 'Conte um pouco sobre a empresa.',
    presente: (dados) => preenchido(dados.institucional.sobre),
  },
  {
    campo: 'institucional.servicos',
    mensagem: 'Inclua pelo menos um produto ou serviço.',
    presente: (dados) => dados.institucional.servicos.length > 0,
  },
  {
    campo: 'legal.politicaPrivacidade',
    mensagem: 'Inclua a Política de Privacidade (há um texto padrão para editar).',
    presente: (dados) => preenchido(dados.legal.politicaPrivacidade),
  },
  {
    campo: 'legal.termosUso',
    mensagem: 'Inclua os Termos de Uso (há um texto padrão para editar).',
    presente: (dados) => preenchido(dados.legal.termosUso),
  },
];

/** Campos obrigatórios para publicar que faltam (RF15), na ordem do formulário. */
export function pendenciasParaPublicar(dados: DadosLanding): CampoInvalido[] {
  return OBRIGATORIOS.filter((item) => !item.presente(dados)).map(({ campo, mensagem }) => ({
    campo,
    mensagem,
  }));
}
