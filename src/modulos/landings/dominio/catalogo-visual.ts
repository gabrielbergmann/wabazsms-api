/** Modelos visuais prontos (protótipo: classic, modern, minimal). */
export const MODELOS_LANDING = ['CORPORATIVO', 'MODERNO', 'MINIMALISTA'] as const;
export type ModeloLanding = (typeof MODELOS_LANDING)[number];

/** Estilos de cor de fundo (protótipo: light, soft, dark). */
export const ESTILOS_LANDING = ['CLARO', 'SUAVE', 'ESCURO'] as const;
export type EstiloLanding = (typeof ESTILOS_LANDING)[number];

export interface DescricaoModelo {
  id: ModeloLanding;
  nome: string;
  descricao: string;
}

export interface DescricaoEstilo {
  id: EstiloLanding;
  nome: string;
}

/** Textos do protótipo (`../wabazsms-docs/prototipo/`), oferecidos ao app (RF06). */
export const DESCRICAO_MODELOS: readonly DescricaoModelo[] = [
  {
    id: 'CORPORATIVO',
    nome: 'Corporativo',
    descricao: 'Cabeçalho tradicional e destaque em duas colunas.',
  },
  {
    id: 'MODERNO',
    nome: 'Moderno',
    descricao: 'Destaque em cor cheia com indicadores da empresa.',
  },
  {
    id: 'MINIMALISTA',
    nome: 'Minimalista',
    descricao: 'Tipografia grande, muito respiro e linhas finas.',
  },
];

export const DESCRICAO_ESTILOS: readonly DescricaoEstilo[] = [
  { id: 'CLARO', nome: 'Claro' },
  { id: 'SUAVE', nome: 'Suave' },
  { id: 'ESCURO', nome: 'Escuro' },
];

/** Paleta sugerida do protótipo; a primeira é a cor inicial. O cliente pode usar outra `#RRGGBB`. */
export const CORES_SUGERIDAS = [
  '#0f7a52',
  '#2a56c6',
  '#171716',
  '#7a3fd1',
  '#c2410c',
  '#0e7490',
  '#be185d',
] as const;

export const COR_INICIAL = CORES_SUGERIDAS[0];
