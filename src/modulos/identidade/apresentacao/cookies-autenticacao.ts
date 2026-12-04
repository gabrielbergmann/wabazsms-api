import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { COOKIE_SESSAO } from '../../../compartilhado/apresentacao/seguranca/guarda-origem';
import type { Ambiente } from '../../../compartilhado/infraestrutura/config/ambiente.esquema';
import {
  DESAFIO_VALIDADE_SEGUNDOS,
  OPCOES_IDENTIDADE,
  type OpcoesIdentidade,
  TENTATIVA_OIDC_VALIDADE_SEGUNDOS,
} from '../aplicacao/opcoes-identidade';

export const COOKIE_DESAFIO_2FA = 'wabazsms_desafio_2fa';
export const COOKIE_TENTATIVA_OAUTH = 'wabazsms_oauth_tentativa';

const CAMINHO_AUTENTICACAO = '/v1/autenticacao';
const CAMINHO_GOOGLE = '/v1/autenticacao/google';

/** Lê um cookie (cookie-parser) como texto; qualquer outra coisa vira `undefined`. */
export function lerCookie(req: Request, nome: string): string | undefined {
  const cookies: Record<string, unknown> = req.cookies;
  const valor = cookies[nome];
  return typeof valor === 'string' && valor !== '' ? valor : undefined;
}

/**
 * Cookies da autenticação (ADR-001 e ADR-004 da spec 002): `HttpOnly`, `SameSite=Lax`,
 * `Secure` em produção, cada um no caminho mais curto possível.
 */
@Injectable()
export class CookiesAutenticacao {
  private readonly seguro: boolean;

  constructor(
    config: ConfigService<Ambiente, true>,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {
    this.seguro = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  definirSessao(res: Response, token: string): void {
    // A sessão nasce agora: o cookie vive até o fim absoluto dela.
    res.cookie(COOKIE_SESSAO, token, this.opcoesCookie('/', this.opcoes.sessao.duracaoSegundos));
  }

  apagarSessao(res: Response): void {
    res.clearCookie(COOKIE_SESSAO, this.opcoesBase('/'));
  }

  definirDesafio(res: Response, token: string): void {
    res.cookie(
      COOKIE_DESAFIO_2FA,
      token,
      this.opcoesCookie(CAMINHO_AUTENTICACAO, DESAFIO_VALIDADE_SEGUNDOS),
    );
  }

  apagarDesafio(res: Response): void {
    res.clearCookie(COOKIE_DESAFIO_2FA, this.opcoesBase(CAMINHO_AUTENTICACAO));
  }

  definirTentativaOauth(res: Response, idTentativa: string): void {
    res.cookie(
      COOKIE_TENTATIVA_OAUTH,
      idTentativa,
      this.opcoesCookie(CAMINHO_GOOGLE, TENTATIVA_OIDC_VALIDADE_SEGUNDOS),
    );
  }

  apagarTentativaOauth(res: Response): void {
    res.clearCookie(COOKIE_TENTATIVA_OAUTH, this.opcoesBase(CAMINHO_GOOGLE));
  }

  private opcoesBase(caminho: string): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.seguro, path: caminho };
  }

  private opcoesCookie(caminho: string, segundos: number): CookieOptions {
    return { ...this.opcoesBase(caminho), maxAge: segundos * 1000 };
  }
}
