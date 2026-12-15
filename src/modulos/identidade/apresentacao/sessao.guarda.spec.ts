import { beforeEach, describe, expect, it } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { PinoLogger } from 'nestjs-pino';
import {
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  OPCOES_TESTE,
  semearUsuario,
} from '../../../../test/falsos/identidade';
import { AcessoExtensao } from '../../../compartilhado/apresentacao/acesso/acesso-extensao.decorator';
import {
  ApenasSessao,
  DefinirPoliticaAcesso,
  ExigeContaVerificada,
  Publica,
} from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import type { ContextoRequisicao } from '../../../compartilhado/apresentacao/contexto-requisicao';
import { IdentidadeRequisicao } from '../../../compartilhado/apresentacao/identidade-requisicao';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { CriarSessaoCasoDeUso } from '../aplicacao/casos-de-uso/criar-sessao.caso-de-uso';
import { ValidarSessaoCasoDeUso } from '../aplicacao/casos-de-uso/validar-sessao.caso-de-uso';
import { CookiesAutenticacao } from './cookies-autenticacao';
import { SessaoGuarda } from './sessao.guarda';

class Rotas {
  @Publica()
  publica(): void {
    return undefined;
  }

  @ApenasSessao()
  daSessao(): void {
    return undefined;
  }

  @ApenasSessao()
  @ExigeContaVerificada()
  verificada(): void {
    return undefined;
  }

  semPolitica(): void {
    return undefined;
  }

  @AcessoExtensao('pedidos:ler')
  daExtensao(): void {
    return undefined;
  }

  @DefinirPoliticaAcesso('CHAVE_API')
  daApiPublica(): void {
    return undefined;
  }
}

interface RequisicaoFalsa {
  method: string;
  path: string;
  ip: string;
  cookies: Record<string, string>;
  cabecalhos: Record<string, string>;
  contexto?: ContextoRequisicao;
  get(nome: string): string | undefined;
}

function requisicao(cookies: Record<string, string> = {}, cabecalhos: Record<string, string> = {}) {
  const req: RequisicaoFalsa = {
    method: 'GET',
    path: '/v1/teste',
    ip: '203.0.113.10',
    cookies,
    cabecalhos,
    get: (nome) => cabecalhos[nome.toLowerCase()],
  };
  return req;
}

/** Fora de uma requisição HTTP real o PinoLogger não aceita `assign`: aqui ele é ignorado. */
class LoggerSemEscopo extends PinoLogger {
  override assign(): void {
    return undefined;
  }
}

const apagados: string[] = [];
const resposta = {
  clearCookie: (nome: string) => apagados.push(nome),
  cookie: () => undefined,
};

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('SessaoGuarda', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let guarda: SessaoGuarda;

  beforeEach(async () => {
    apagados.length = 0;
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    const logger = new LoggerSemEscopo({ pinoHttp: { level: 'silent' } });
    guarda = new SessaoGuarda(
      new Reflector(),
      kit.modulo.get(ValidarSessaoCasoDeUso),
      new IdentidadeRequisicao(logger),
      new CookiesAutenticacao(new ConfigService({ NODE_ENV: 'test' }), OPCOES_TESTE),
      logger,
    );
  });

  const executar = (rota: keyof Rotas, req: RequisicaoFalsa) =>
    guarda.canActivate(new ExecutionContextHost([req, resposta], Rotas, Rotas.prototype[rota]));

  async function sessaoDe(usuarioId: string, extensaoId?: string): Promise<string> {
    const { token } = await kit.modulo.get(CriarSessaoCasoDeUso).executar({
      usuarioId,
      segundoFatorVerificado: true,
      ip: 'ip',
      agenteUsuario: 'a',
      ...(extensaoId === undefined ? {} : { extensaoId, organizacaoAtivaId: 'org-1' }),
    });
    return token;
  }

  it('rota pública passa sem cookie; fora de HTTP não interfere', async () => {
    expect(await executar('publica', requisicao())).toBe(true);
    const ws = new ExecutionContextHost([], Rotas, Rotas.prototype.semPolitica);
    ws.setType('ws');
    expect(await guarda.canActivate(ws)).toBe(true);
  });

  it('rota da API pública (spec 009) fica com a guarda da chave, com ou sem Bearer', async () => {
    expect(await executar('daApiPublica', requisicao())).toBe(true);
    expect(await executar('daApiPublica', requisicao({}, { authorization: 'Bearer wsms_x' }))).toBe(
      true,
    );
  });

  it('rota sem política é recusada com 403 mesmo com sessão válida (falha fechada)', async () => {
    const usuario = semearUsuario(falsos);
    const req = requisicao({ wabazsms_sessao: await sessaoDe(usuario.id) });
    expect(await codigoDoErro(executar('semPolitica', req))).toBe('ACESSO_ROTA_SEM_POLITICA');
  });

  it('sem cookie, com Bearer ou com sessão inválida responde 401 (e apaga o cookie)', async () => {
    expect(await codigoDoErro(executar('daSessao', requisicao()))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
    const usuario = semearUsuario(falsos);
    const token = await sessaoDe(usuario.id);
    const bearer = requisicao({ wabazsms_sessao: token }, { authorization: 'Bearer chave' });
    expect(await codigoDoErro(executar('daSessao', bearer))).toBe('IDENTIDADE_NAO_AUTENTICADO');
    expect(
      await codigoDoErro(executar('daSessao', requisicao({ wabazsms_sessao: 'invalido' }))),
    ).toBe('IDENTIDADE_NAO_AUTENTICADO');
    expect(apagados).toEqual(['wabazsms_sessao']);
  });

  describe('política EXTENSAO (RF06 da spec 012)', () => {
    const ID_EXTENSAO = 'abcdefghijklmnopabcdefghijklmnop';
    const bearer = (token: string, cookies: Record<string, string> = {}) =>
      requisicao(cookies, { authorization: `Bearer ${token}` });

    it('aceita o Bearer da extensão e preenche o contexto', async () => {
      const usuario = semearUsuario(falsos);
      const req = bearer(await sessaoDe(usuario.id, ID_EXTENSAO));
      expect(await executar('daExtensao', req)).toBe(true);
      expect(req.contexto).toMatchObject({ usuarioId: usuario.id, organizacaoId: 'org-1' });
    });

    it('recusa token do app no Bearer, token no cookie, esquema errado e ausência', async () => {
      const usuario = semearUsuario(falsos);
      const doApp = await sessaoDe(usuario.id);
      const daExtensao = await sessaoDe(usuario.id, ID_EXTENSAO);
      for (const req of [
        bearer(doApp),
        bearer(doApp, { wabazsms_sessao: doApp }),
        bearer('invalido'),
        requisicao(),
        requisicao({ wabazsms_sessao: doApp }),
        requisicao({ wabazsms_sessao: daExtensao }),
        requisicao({}, { authorization: `Basic ${daExtensao}` }),
        requisicao({}, { authorization: `Bearer ${daExtensao} extra` }),
      ]) {
        expect(await codigoDoErro(executar('daExtensao', req))).toBe('IDENTIDADE_NAO_AUTENTICADO');
      }
      // A recusa da extensão não mexe no cookie do app.
      expect(apagados).toEqual([]);
    });

    it('o token da extensão não vale nas rotas do app, nem no cookie nem no Bearer', async () => {
      const usuario = semearUsuario(falsos);
      const token = await sessaoDe(usuario.id, ID_EXTENSAO);
      for (const rota of ['daSessao', 'verificada'] as const) {
        for (const req of [requisicao({ wabazsms_sessao: token }), bearer(token)]) {
          expect(await codigoDoErro(executar(rota, req))).toBe('IDENTIDADE_NAO_AUTENTICADO');
        }
      }
      // A recusa por tipo não encerra a sessão da extensão.
      expect(await executar('daExtensao', bearer(token))).toBe(true);
    });
  });

  it('usuário bloqueado recebe 403 sem apagar o cookie aqui', async () => {
    const usuario = semearUsuario(falsos, { bloqueado: true });
    const req = requisicao({ wabazsms_sessao: await sessaoDe(usuario.id) });
    expect(await codigoDoErro(executar('daSessao', req))).toBe('IDENTIDADE_USUARIO_BLOQUEADO');
    expect(apagados).toEqual([]);
  });

  it('preenche o contexto da requisição com sessão, usuário e organização ativa', async () => {
    const usuario = semearUsuario(falsos);
    await falsos.organizacoes.criar({
      usuarioId: usuario.id,
      nome: 'Maria',
      documentoTipo: 'CPF',
      documentoNumero: '52998224725',
      email: usuario.email,
    });
    const req = requisicao({ wabazsms_sessao: await sessaoDe(usuario.id) });
    expect(await executar('daSessao', req)).toBe(true);
    expect(req.contexto).toMatchObject({
      usuarioId: usuario.id,
      organizacaoId: 'org-1',
      perfilPlataforma: null,
      segundoFatorVerificado: true,
      emailConfirmado: true,
      cadastroCompleto: true,
      doisFatoresAtivo: false,
    });
    expect(req.contexto?.sessaoId).toEqual(expect.any(String));
  });

  it('@ExigeContaVerificada recusa e-mail não confirmado e cadastro incompleto', async () => {
    const naoConfirmado = semearUsuario(falsos, { emailConfirmado: false });
    const req = requisicao({ wabazsms_sessao: await sessaoDe(naoConfirmado.id) });
    expect(await codigoDoErro(executar('verificada', req))).toBe('IDENTIDADE_EMAIL_NAO_CONFIRMADO');

    const semDocumento = semearUsuario(falsos, { email: 'g@gmail.com', documento: null });
    const outra = requisicao({ wabazsms_sessao: await sessaoDe(semDocumento.id) });
    expect(await codigoDoErro(executar('verificada', outra))).toBe(
      'IDENTIDADE_CADASTRO_INCOMPLETO',
    );
    expect(await executar('daSessao', outra)).toBe(true);
    expect(outra.contexto?.organizacaoId).toBeUndefined();

    const completo = semearUsuario(falsos, { email: 'ok@x.com' });
    const req3 = requisicao({ wabazsms_sessao: await sessaoDe(completo.id) });
    expect(await executar('verificada', req3)).toBe(true);
  });
});
