import { z } from 'zod';

// Regras de entrada e contratos de resposta da spec 003. Corpos com `z.strictObject`.

const perfilMembro = z.enum(['ADMIN', 'OPERADOR', 'FINANCEIRO']);
const statusMembro = z.enum(['ATIVO', 'DESATIVADO']);
const situacaoConvite = z.enum(['PENDENTE', 'EXPIRADO', 'ACEITO', 'CANCELADO']);
const email = z
  .email()
  .max(254)
  .transform((valor) => valor.toLowerCase());
const documento = z
  .string()
  .min(11)
  .max(18)
  .regex(/^[\d./-]+$/, { error: 'Use só números, ponto, hífen e barra.' });
const telefone = z.string().regex(/^\+55\d{10,11}$/, {
  error: 'Use o formato +55 com DDD e número, só com dígitos (ex.: +5511988887777).',
});
const tokenConvite = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, { error: 'Convite inválido. Peça um novo convite.' });
const dataIso = z.iso.datetime();

const paginacao = {
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(20),
};

export const idEsquema = z.object({ id: z.uuid() });
export type IdEntrada = z.infer<typeof idEsquema>;

// Organização

export const editarOrganizacaoEsquema = z
  .strictObject({
    nome: z.string().trim().min(2).max(120).optional(),
    documento: documento.optional(),
    emailContato: email.optional(),
    telefone: telefone.nullable().optional(),
  })
  .refine((corpo) => Object.values(corpo).some((valor) => valor !== undefined), {
    error: 'Informe ao menos um campo para alterar.',
  })
  .meta({ id: 'EditarOrganizacaoEntrada' });
export type EditarOrganizacaoEntrada = z.infer<typeof editarOrganizacaoEsquema>;

export const organizacaoEsquema = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    documento: z.object({ tipo: z.enum(['CPF', 'CNPJ']), numero: z.string() }),
    emailContato: z.string(),
    telefone: z.string().nullable(),
    status: z.enum(['ATIVA', 'BLOQUEADA']),
    criadoEm: dataIso,
  })
  .meta({ id: 'Organizacao' });
export type OrganizacaoResposta = z.infer<typeof organizacaoEsquema>;

// Membros

export const listarMembrosEsquema = z.object({
  ...paginacao,
  status: statusMembro.optional(),
  perfil: perfilMembro.optional(),
});
export type ListarMembrosEntrada = z.infer<typeof listarMembrosEsquema>;

export const alterarPerfilEsquema = z
  .strictObject({ perfil: perfilMembro })
  .meta({ id: 'AlterarPerfilMembroEntrada' });
export type AlterarPerfilEntrada = z.infer<typeof alterarPerfilEsquema>;

export const membroEsquema = z
  .object({
    id: z.uuid(),
    usuarioId: z.uuid(),
    nome: z.string(),
    email: z.string(),
    perfil: perfilMembro,
    status: statusMembro,
    ultimoAcessoEm: dataIso.nullable(),
    criadoEm: dataIso,
    voce: z.boolean(),
  })
  .meta({ id: 'Membro' });
export type MembroResposta = z.infer<typeof membroEsquema>;

export const paginaMembrosEsquema = z
  .object({
    itens: z.array(membroEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaMembros' });
export type PaginaMembrosResposta = z.infer<typeof paginaMembrosEsquema>;

// Convites

export const listarConvitesEsquema = z.object({
  ...paginacao,
  situacao: situacaoConvite.optional(),
});
export type ListarConvitesEntrada = z.infer<typeof listarConvitesEsquema>;

export const criarConviteEsquema = z
  .strictObject({ email, perfil: perfilMembro })
  .meta({ id: 'CriarConviteEntrada' });
export type CriarConviteEntrada = z.infer<typeof criarConviteEsquema>;

export const consultarConviteEsquema = z
  .strictObject({ token: tokenConvite })
  .meta({ id: 'ConsultarConviteEntrada' });
export type ConsultarConviteEntrada = z.infer<typeof consultarConviteEsquema>;

export const conviteEsquema = z
  .object({
    id: z.uuid(),
    email: z.string(),
    perfil: perfilMembro,
    situacao: situacaoConvite,
    convidadoPor: z.object({ usuarioId: z.uuid(), nome: z.string() }),
    expiraEm: dataIso,
    ultimoEnvioEm: dataIso,
    envios: z.number().int(),
    aceitoEm: dataIso.nullable(),
    criadoEm: dataIso,
  })
  .meta({ id: 'Convite' });
export type ConviteResposta = z.infer<typeof conviteEsquema>;

export const paginaConvitesEsquema = z
  .object({
    itens: z.array(conviteEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaConvites' });
export type PaginaConvitesResposta = z.infer<typeof paginaConvitesEsquema>;

export const conviteConsultaEsquema = z
  .object({
    organizacaoNome: z.string(),
    perfil: perfilMembro,
    email: z.string(),
    expiraEm: dataIso,
    contaExistente: z.boolean(),
  })
  .meta({ id: 'ConviteConsulta' });
export type ConviteConsultaResposta = z.infer<typeof conviteConsultaEsquema>;
