import { z } from 'zod';
import { Documento } from '../../../compartilhado/dominio/documento.valor';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { ESTILOS_LANDING, MODELOS_LANDING } from '../dominio/catalogo-visual';
import { MAXIMO_IMAGENS_GALERIA } from '../dominio/dados-landing';
import { USOS_IMAGEM_LANDING } from '../dominio/imagem-landing';
import { STATUS_LANDING } from '../dominio/landing.entidade';
import { TIPOS_PUBLICACAO_LANDING } from '../dominio/publicacao-landing';

// Entradas e contratos de resposta das landings (spec 008, Contratos). Esquemas estritos
// (campo desconhecido = 400), todo texto com tamanho máximo e sem caractere de controle
// (RF02). Os textos são guardados como texto puro: só o renderizador gera HTML, escapando.
// O esquema `dadosLandingEsquema` também valida o `jsonb` lido do banco (ADR-004).

const SEM_CONTROLE = /^[^\p{Cc}\u2028\u2029]*$/u;
const SEM_CONTROLE_MULTILINHA = /^(?:[^\p{Cc}\u2028\u2029]|\r|\n)*$/u;

/** Texto de uma linha, sem caractere de controle. */
function linha(minimo: number, maximo: number) {
  return z
    .string()
    .trim()
    .min(minimo)
    .max(maximo)
    .regex(SEM_CONTROLE, { error: 'Use só texto, sem quebra de linha ou caractere especial.' });
}

/** Texto com parágrafos: só a quebra de linha é aceita entre os caracteres de controle. */
function multilinha(maximo: number) {
  return z
    .string()
    .trim()
    .max(maximo)
    .regex(SEM_CONTROLE_MULTILINHA, { error: 'Use só texto, sem caractere especial.' });
}

export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

function cnpjValido(digitos: string): boolean {
  try {
    return Documento.criar(digitos).tipo === 'CNPJ';
  } catch (erro) {
    if (erro instanceof ErroDominio) return false;
    throw erro;
  }
}

/** URL `https:` sem usuário nem senha (RF26: `javascript:` e afins nunca viram link). */
export function siteValido(texto: string): boolean {
  if (!SEM_CONTROLE.test(texto) || /\s/.test(texto)) return false;
  try {
    const url = new URL(texto);
    return (
      url.protocol === 'https:' &&
      url.username === '' &&
      url.password === '' &&
      url.hostname.includes('.')
    );
  } catch {
    return false;
  }
}

const telefone = z.string().regex(/^\d{10,13}$/, { error: 'Use só dígitos, com DDI e DDD.' });

export const empresaEsquema = z.strictObject({
  nomeEmpresa: linha(2, 120).optional(),
  razaoSocial: linha(0, 150).optional(),
  segmento: linha(0, 80).optional(),
  cnpj: z
    .string()
    .regex(/^\d{14}$/, { error: 'Use os 14 dígitos do CNPJ.' })
    .refine(cnpjValido, { error: 'Confira o CNPJ: os dígitos não batem.' })
    .optional(),
  anoFundacao: z
    .number()
    .int()
    .min(1800)
    .refine((ano) => ano <= new Date().getUTCFullYear(), {
      error: 'O ano de fundação não pode ser no futuro.',
    })
    .optional(),
  descricao: multilinha(300).optional(),
});

export const redesSociaisEsquema = z.strictObject({
  instagram: z
    .string()
    .regex(/^[A-Za-z0-9._]{1,30}$/, { error: 'Use só o nome do perfil, sem @ nem link.' })
    .optional(),
  facebook: z
    .string()
    .regex(/^[A-Za-z0-9.-]{1,80}$/, { error: 'Use só o nome da página, sem link.' })
    .optional(),
  linkedin: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,100}$/, { error: 'Use só o identificador da página, sem link.' })
    .optional(),
  site: z
    .string()
    .max(200)
    .refine(siteValido, { error: 'Use um endereço que comece com https://.' })
    .optional(),
});

export const contatoEsquema = z.strictObject({
  telefone: telefone.optional(),
  whatsapp: telefone.optional(),
  email: z.email({ error: 'Informe um e-mail válido.' }).max(254).optional(),
  endereco: linha(0, 200).optional(),
  cidade: linha(0, 100).optional(),
  uf: z.enum(UFS).optional(),
  pais: linha(0, 60).optional(),
  horarioAtendimento: linha(0, 120).optional(),
  redesSociais: redesSociaisEsquema.optional(),
});

export const servicoEsquema = z.strictObject({
  titulo: linha(1, 80),
  descricao: multilinha(300).optional(),
});

export const institucionalEsquema = z.strictObject({
  sobre: multilinha(3000).optional(),
  servicos: z.array(servicoEsquema).max(8).default([]),
});

export const legalEsquema = z.strictObject({
  politicaPrivacidade: multilinha(20_000).optional(),
  termosUso: multilinha(20_000).optional(),
  informacoesAdicionais: multilinha(2000).optional(),
});

export const identidadeVisualEsquema = z.strictObject({
  modelo: z.enum(MODELOS_LANDING),
  corPrincipal: z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: 'Use uma cor no formato #RRGGBB.' }),
  estilo: z.enum(ESTILOS_LANDING),
  logoImagemId: z.uuid().nullable().default(null),
  galeriaImagemIds: z
    .array(z.uuid())
    .max(MAXIMO_IMAGENS_GALERIA)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'Imagem repetida na galeria.' })
    .default([]),
});

/** Conteúdo completo (leitura do `jsonb`). */
export const dadosLandingEsquema = z.strictObject({
  empresa: empresaEsquema,
  contato: contatoEsquema,
  institucional: institucionalEsquema,
  legal: legalEsquema,
  identidadeVisual: identidadeVisualEsquema,
});

/** Seções enviadas: cada uma substitui a atual inteira (RF03). */
export const secoesLandingEsquema = z
  .strictObject({
    empresa: empresaEsquema.optional(),
    contato: contatoEsquema.optional(),
    institucional: institucionalEsquema.optional(),
    legal: legalEsquema.optional(),
    identidadeVisual: identidadeVisualEsquema.optional(),
  })
  .meta({ id: 'SecoesLanding' });

/** O padrão do slug é conferido pelo domínio, com os códigos `LANDING_SLUG_*` (RF04). */
const slugEntrada = z.string().max(63);

export const criarLandingEsquema = z
  .strictObject({
    nome: linha(2, 120),
    slug: slugEntrada.optional(),
    dados: secoesLandingEsquema.optional(),
  })
  .meta({ id: 'CriarLandingEntrada' });
export type CriarLandingEntrada = z.infer<typeof criarLandingEsquema>;

export const atualizarLandingEsquema = z
  .strictObject({
    nome: linha(2, 120).optional(),
    slug: slugEntrada.optional(),
    dados: secoesLandingEsquema.optional(),
  })
  .meta({ id: 'AtualizarLandingEntrada' });
export type AtualizarLandingEntrada = z.infer<typeof atualizarLandingEsquema>;

export const idLandingEsquema = z.object({ id: z.uuid() });
export type IdLandingEntrada = z.infer<typeof idLandingEsquema>;

export const idImagemLandingEsquema = z.object({ id: z.uuid(), imagemId: z.uuid() });
export type IdImagemLandingEntrada = z.infer<typeof idImagemLandingEsquema>;

export const listarLandingsEsquema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(STATUS_LANDING).optional(),
});
export type ListarLandingsEntrada = z.infer<typeof listarLandingsEsquema>;

export const verificarSlugEsquema = z.object({ slug: slugEntrada });
export type VerificarSlugEntrada = z.infer<typeof verificarSlugEsquema>;

export const enviarImagemEsquema = z
  .strictObject({ uso: z.enum(USOS_IMAGEM_LANDING) })
  .meta({ id: 'EnviarImagemLandingEntrada' });
export type EnviarImagemEntrada = z.infer<typeof enviarImagemEsquema>;

export const publicarLandingEsquema = z
  .strictObject({ prazoHoras: z.number().int(), cienteSemGarantia: z.boolean() })
  .meta({ id: 'PublicarLandingEntrada' });
export type PublicarLandingEntrada = z.infer<typeof publicarLandingEsquema>;

export const renovarLandingEsquema = z
  .strictObject({ prazoHoras: z.number().int() })
  .meta({ id: 'RenovarLandingEntrada' });
export type RenovarLandingEntrada = z.infer<typeof renovarLandingEsquema>;

// Respostas.

const dataIso = z.iso.datetime();

export const catalogoVisualEsquema = z
  .object({
    modelos: z.array(
      z.object({ id: z.enum(MODELOS_LANDING), nome: z.string(), descricao: z.string() }),
    ),
    cores: z.array(z.string()),
    estilos: z.array(z.object({ id: z.enum(ESTILOS_LANDING), nome: z.string() })),
  })
  .meta({ id: 'CatalogoVisualLanding' });
export type CatalogoVisualResposta = z.infer<typeof catalogoVisualEsquema>;

export const precosLandingEsquema = z
  .object({
    itens: z.array(z.object({ prazoHoras: z.number().int(), precoCentavos: z.number().int() })),
  })
  .meta({ id: 'PrecosLanding' });
export type PrecosLandingResposta = z.infer<typeof precosLandingEsquema>;

export const disponibilidadeSlugEsquema = z
  .object({
    disponivel: z.boolean(),
    motivo: z.enum(['INVALIDO', 'RESERVADO', 'EM_USO']).nullable(),
  })
  .meta({ id: 'DisponibilidadeSlug' });
export type DisponibilidadeSlugResposta = z.infer<typeof disponibilidadeSlugEsquema>;

export const imagemLandingRespostaEsquema = z
  .object({
    id: z.uuid(),
    uso: z.enum(USOS_IMAGEM_LANDING),
    largura: z.number().int(),
    altura: z.number().int(),
    tamanhoBytes: z.number().int(),
    criadoEm: dataIso,
  })
  .meta({ id: 'ImagemLanding' });
export type ImagemLandingResposta = z.infer<typeof imagemLandingRespostaEsquema>;

export const landingRespostaEsquema = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    slug: z.string().nullable(),
    url: z.string().nullable(),
    status: z.enum(STATUS_LANDING),
    slugEditavel: z.boolean(),
    venceEm: dataIso.nullable(),
    vencidaEm: dataIso.nullable(),
    renovavelAte: dataIso.nullable(),
    publicadaPrimeiraVezEm: dataIso.nullable(),
    pendencias: z.array(z.object({ campo: z.string(), mensagem: z.string() })),
    dados: dadosLandingEsquema,
    imagens: z.array(imagemLandingRespostaEsquema),
    criadoEm: dataIso,
    atualizadoEm: dataIso,
  })
  .meta({ id: 'Landing' });
export type LandingResposta = z.infer<typeof landingRespostaEsquema>;

export const paginaLandingsEsquema = z
  .object({
    itens: z.array(landingRespostaEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaLandings' });
export type PaginaLandingsResposta = z.infer<typeof paginaLandingsEsquema>;

export const textosLegaisEsquema = z
  .object({ politicaPrivacidade: z.string(), termosUso: z.string() })
  .meta({ id: 'TextosLegaisLanding' });
export type TextosLegaisResposta = z.infer<typeof textosLegaisEsquema>;

export const previaLandingEsquema = z
  .object({ url: z.string(), expiraEm: dataIso })
  .meta({ id: 'PreviaLanding' });
export type PreviaLandingResposta = z.infer<typeof previaLandingEsquema>;

export const publicacaoLandingEsquema = z
  .object({
    id: z.uuid(),
    tipo: z.enum(TIPOS_PUBLICACAO_LANDING),
    prazoHoras: z.number().int(),
    precoCentavos: z.number().int(),
    venceEmAntes: dataIso.nullable(),
    venceEmDepois: dataIso,
    cienteSemGarantiaEm: dataIso.nullable(),
    criadoPorUsuarioId: z.uuid(),
    criadoEm: dataIso,
  })
  .meta({ id: 'PublicacaoLanding' });
export type PublicacaoLandingResposta = z.infer<typeof publicacaoLandingEsquema>;

export const resultadoPublicacaoEsquema = z
  .object({ landing: landingRespostaEsquema, publicacao: publicacaoLandingEsquema })
  .meta({ id: 'ResultadoPublicacaoLanding' });
export type ResultadoPublicacaoResposta = z.infer<typeof resultadoPublicacaoEsquema>;

export const publicacoesLandingEsquema = z
  .object({ itens: z.array(publicacaoLandingEsquema) })
  .meta({ id: 'PublicacoesLanding' });
export type PublicacoesLandingResposta = z.infer<typeof publicacoesLandingEsquema>;
