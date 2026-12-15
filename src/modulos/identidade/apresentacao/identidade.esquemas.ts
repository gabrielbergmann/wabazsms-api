import { z } from 'zod';
import {
  PERMISSOES_ORGANIZACAO,
  PERMISSOES_PLATAFORMA,
} from '../../../compartilhado/dominio/permissoes';

// Regras de entrada da spec 002 (Contratos). Corpos com `z.strictObject`: campo a mais é erro.

const nome = z.string().trim().min(2).max(120);
const email = z.email().max(254);
const senha = z.string().min(12).max(128);
const documento = z
  .string()
  .min(11)
  .max(18)
  .regex(/^[\d./-]+$/, { error: 'Use só números, ponto, hífen e barra.' });
/** Opcional no formato: sem token, o Turnstile recusa com 403 (`IDENTIDADE_ROBO_NAO_CONFIRMADO`). */
const tokenTurnstile = z.string().max(2048).optional();
const codigo = z.string().regex(/^\d{6}$/, { error: 'Informe os 6 números do aplicativo.' });
const codigoRecuperacao = z
  .string()
  .regex(/^[A-Za-z2-7]{5}-[A-Za-z2-7]{5}$/, { error: 'Use o formato XXXXX-XXXXX.' });
const tokenOpaco = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, { error: 'Link inválido. Peça um novo e-mail.' });

/** Caminho relativo do app: começa com `/`, não com `//` nem `/\`, sem espaços. */
export const caminhoRetorno = z
  .string()
  .max(200)
  .regex(/^\/(?![/\\])[^\s\\]*$/, { error: 'Caminho de retorno inválido.' });

/** Token do link de convite (spec 003): 43 caracteres base64url. */
export const tokenConvite = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, { error: 'Convite inválido. Peça um novo convite.' });

export const cadastroEsquema = z
  .strictObject({
    nome,
    email,
    senha,
    documento,
    tokenTurnstile,
    tokenConvite: tokenConvite.optional(),
  })
  .meta({ id: 'CadastroEntrada' });
export type CadastroEntrada = z.infer<typeof cadastroEsquema>;

export const loginEsquema = z
  .strictObject({ email, senha: z.string().min(1).max(128), tokenTurnstile })
  .meta({ id: 'LoginEntrada' });
export type LoginEntrada = z.infer<typeof loginEsquema>;

/** `{ codigo }` ou `{ codigoRecuperacao }`, um dos dois. */
export const codigoDoisFatoresEsquema = z
  .strictObject({ codigo: codigo.optional(), codigoRecuperacao: codigoRecuperacao.optional() })
  .refine((corpo) => (corpo.codigo === undefined) !== (corpo.codigoRecuperacao === undefined), {
    error: 'Informe o código do aplicativo ou um código de recuperação.',
    path: ['codigo'],
  })
  .meta({ id: 'CodigoDoisFatoresEntrada' });
export type CodigoDoisFatoresEntrada = z.infer<typeof codigoDoisFatoresEsquema>;

export const codigoTotpEsquema = z.strictObject({ codigo }).meta({ id: 'CodigoTotpEntrada' });
export type CodigoTotpEntrada = z.infer<typeof codigoTotpEsquema>;

export const confirmarEmailEsquema = z
  .strictObject({ token: tokenOpaco })
  .meta({ id: 'ConfirmarEmailEntrada' });
export type ConfirmarEmailEntrada = z.infer<typeof confirmarEmailEsquema>;

export const esqueciSenhaEsquema = z
  .strictObject({ email, tokenTurnstile })
  .meta({ id: 'EsqueciSenhaEntrada' });
export type EsqueciSenhaEntrada = z.infer<typeof esqueciSenhaEsquema>;

export const redefinirSenhaEsquema = z
  .strictObject({ token: tokenOpaco, novaSenha: senha })
  .meta({ id: 'RedefinirSenhaEntrada' });
export type RedefinirSenhaEntrada = z.infer<typeof redefinirSenhaEsquema>;

export const completarCadastroEsquema = z
  .strictObject({ documento })
  .meta({ id: 'CompletarCadastroEntrada' });
export type CompletarCadastroEntrada = z.infer<typeof completarCadastroEsquema>;

export const inicioGoogleEsquema = z.object({ retorno: caminhoRetorno.optional() });
export type InicioGoogleEntrada = z.infer<typeof inicioGoogleEsquema>;

export const trocarOrganizacaoAtivaEsquema = z
  .strictObject({ organizacaoId: z.uuid() })
  .meta({ id: 'TrocarOrganizacaoAtivaEntrada' });
export type TrocarOrganizacaoAtivaEntrada = z.infer<typeof trocarOrganizacaoAtivaEsquema>;

export const aceitarConviteEsquema = z
  .strictObject({ token: tokenConvite })
  .meta({ id: 'AceitarConviteEntrada' });
export type AceitarConviteEntrada = z.infer<typeof aceitarConviteEsquema>;

export const idSessaoEsquema = z.object({ id: z.uuid() });
export type IdSessaoEntrada = z.infer<typeof idSessaoEsquema>;

// Respostas (contratos do OpenAPI).

const perfilMembro = z.enum(['ADMIN', 'OPERADOR', 'FINANCEIRO']);

export const sessaoAtualEsquema = z
  .object({
    usuario: z.object({
      id: z.uuid(),
      nome: z.string(),
      email: z.email(),
      emailConfirmado: z.boolean(),
      cadastroCompleto: z.boolean(),
      doisFatoresAtivo: z.boolean(),
      perfilPlataforma: z.enum(['SUPER_ADMIN', 'SUPORTE']).nullable(),
      temSenha: z.boolean(),
      googleVinculado: z.boolean(),
      permissoesPlataforma: z.array(z.enum(PERMISSOES_PLATAFORMA)),
    }),
    organizacoes: z.array(
      z.object({
        id: z.uuid(),
        nome: z.string(),
        perfil: perfilMembro,
        status: z.enum(['ATIVA', 'BLOQUEADA']),
      }),
    ),
    organizacaoAtiva: z
      .object({
        id: z.uuid(),
        nome: z.string(),
        perfil: perfilMembro,
        permissoes: z.array(z.enum(PERMISSOES_ORGANIZACAO)),
        exigeSegundoFator: z.boolean(),
      })
      .nullable(),
    sessao: z.object({ id: z.uuid(), expiraEm: z.iso.datetime() }),
  })
  .meta({ id: 'SessaoAtual' });
export type SessaoAtualResposta = z.infer<typeof sessaoAtualEsquema>;

export const sessaoResumoEsquema = z
  .object({
    id: z.uuid(),
    /** `EXTENSAO`: acesso só de leitura da extensão de navegador (spec 012). */
    tipo: z.enum(['APP', 'EXTENSAO']),
    criadaEm: z.iso.datetime(),
    ultimoUsoEm: z.iso.datetime(),
    expiraEm: z.iso.datetime(),
    ip: z.string(),
    agenteUsuario: z.string(),
    atual: z.boolean(),
  })
  .meta({ id: 'SessaoResumo' });

export const listaSessoesEsquema = z
  .object({ itens: z.array(sessaoResumoEsquema) })
  .meta({ id: 'ListaSessoes' });
export type ListaSessoesResposta = z.infer<typeof listaSessoesEsquema>;

export const opcoesAutenticacaoEsquema = z
  .object({ googleHabilitado: z.boolean() })
  .meta({ id: 'OpcoesAutenticacao' });

export const resultadoLoginEsquema = z
  .object({ resultado: z.enum(['AUTENTICADO', 'SEGUNDO_FATOR_EXIGIDO']) })
  .meta({ id: 'ResultadoLogin' });

export const resultadoSegundoFatorEsquema = z
  .object({
    resultado: z.literal('AUTENTICADO'),
    /** Caminho do app guardado no início do login com Google; `null` no login com senha. */
    retorno: z.string().nullable(),
  })
  .meta({ id: 'ResultadoSegundoFator' });

export const emailConfirmadoEsquema = z
  .object({ emailConfirmado: z.literal(true), cadastroCompleto: z.boolean() })
  .meta({ id: 'EmailConfirmado' });

export const mensagemEsquema = z.object({ mensagem: z.string() }).meta({ id: 'Mensagem' });

export const configuracaoDoisFatoresEsquema = z
  .object({ segredoBase32: z.string(), otpauthUri: z.string() })
  .meta({ id: 'ConfiguracaoDoisFatores' });

export const codigosRecuperacaoEsquema = z
  .object({ codigosRecuperacao: z.array(z.string()).length(10) })
  .meta({ id: 'CodigosRecuperacao' });
