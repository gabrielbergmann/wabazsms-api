import { createHash } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import request, { type Response } from 'supertest';
import { decodificarBase32 } from '../../src/modulos/identidade/dominio/base32';
import { Totp } from '../../src/modulos/identidade/dominio/totp';
import { HmacNode } from '../../src/modulos/identidade/infraestrutura/adaptadores/hmac-node';
import { FILA_NOTIFICACOES_EMAIL } from '../../src/modulos/notificacoes/infraestrutura/fila-email.bullmq';

export const APP_URL = 'http://localhost:5180';
export const COOKIE_SESSAO = 'wabazsms_sessao';
export const COOKIE_DESAFIO = 'wabazsms_desafio_2fa';
/** Senha só de teste (nunca uma senha real). */
export const SENHA_TESTE = 'senha-de-teste-integracao-42';
export const CPF_TESTE = '529.982.247-25';

export type Agente = ReturnType<typeof request.agent>;

/** Navegador falso: guarda cookies entre as requisições e manda `Origin` do app. */
export function navegador(app: NestExpressApplication): Agente {
  return request.agent(app.getHttpAdapter().getInstance()).set('Origin', APP_URL);
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

/** Corpo da resposta (Problem Details ou contrato) como objeto. */
export function corpo(resposta: Response): Record<string, unknown> {
  const valor: unknown = resposta.body;
  return ehObjeto(valor) ? valor : {};
}

/** Valor e atributos de um cookie do `Set-Cookie` da resposta. */
export function cookieDe(
  resposta: Response,
  nome: string,
): { valor: string; atributos: string } | null {
  const cabecalho: unknown = resposta.headers['set-cookie'];
  const lista = Array.isArray(cabecalho) ? cabecalho.map(String) : [];
  const linha = lista.find((item) => item.startsWith(`${nome}=`));
  if (linha === undefined) return null;
  const [par = '', ...resto] = linha.split(';');
  return { valor: decodeURIComponent(par.slice(nome.length + 1)), atributos: resto.join(';') };
}

export const sha256 = (texto: string): string => createHash('sha256').update(texto).digest('hex');

/** Libera o limite por IP de autenticação (10/min) entre blocos de um mesmo teste. */
export async function liberarLimiteIp(redis: Redis): Promise<void> {
  const chaves = await redis.keys('limite:autenticacao:*');
  if (chaves.length > 0) await redis.del(...chaves);
}

const totp = new Totp(new HmacNode());

/** Passo TOTP do relógio real. */
export function passoAtual(): bigint {
  return totp.passoDe(new Date());
}

/** Código TOTP de um passo para o segredo base32 devolvido pela configuração da 2FA. */
export function codigoTotp(segredoBase32: string, passo: bigint): string {
  const segredo = decodificarBase32(segredoBase32);
  if (segredo === null) throw new Error('segredo base32 inválido');
  return totp.gerar(segredo, passo);
}

export interface DadosCadastro {
  nome?: string;
  email: string;
  senha?: string;
  documento?: string;
  tokenTurnstile?: string;
}

/** `POST /v1/autenticacao/cadastro` com dados válidos por padrão. */
export function cadastrar(agente: Agente, dados: DadosCadastro): Promise<Response> {
  return agente.post('/v1/autenticacao/cadastro').send({
    nome: dados.nome ?? 'Maria Teste',
    email: dados.email,
    senha: dados.senha ?? SENHA_TESTE,
    documento: dados.documento ?? CPF_TESTE,
    tokenTurnstile: dados.tokenTurnstile ?? 'cadastro',
  });
}

/** `POST /v1/autenticacao/login` com o token do Turnstile falso que aprova. */
export function entrar(agente: Agente, email: string, senha = SENHA_TESTE): Promise<Response> {
  return agente.post('/v1/autenticacao/login').send({ email, senha, tokenTurnstile: 'login' });
}

/** Fila `notificacoes-email` do BullMQ, para conferir os jobs enfileirados. */
export function filaEmail(app: NestExpressApplication): Queue {
  return app.get<Queue>(getQueueToken(FILA_NOTIFICACOES_EMAIL));
}
