import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio, ErroValidacao } from '../../../../compartilhado/dominio/erro-dominio';
import { CadastrarUsuarioCasoDeUso } from './cadastrar-usuario.caso-de-uso';
import { CompletarCadastroCasoDeUso } from './completar-cadastro.caso-de-uso';
import { ConfirmarEmailCasoDeUso } from './confirmar-email.caso-de-uso';
import { ReenviarConfirmacaoEmailCasoDeUso } from './reenviar-confirmacao-email.caso-de-uso';

const ENTRADA = {
  nome: 'Maria Souza',
  email: ' Maria@Exemplo.com.br ',
  senha: 'senha-forte-de-teste',
  documento: '529.982.247-25',
  tokenTurnstile: 'token-ok',
  ip: '203.0.113.10',
  agenteUsuario: 'jest',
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

/** Token do link do último e-mail de confirmação enfileirado. */
function tokenDoUltimoEmail(falsos: FalsosIdentidade): string {
  const ultimo = falsos.emails.enviados.at(-1);
  if (ultimo?.modelo !== 'CONFIRMACAO_EMAIL') throw new Error('sem e-mail de confirmação');
  return new URL(ultimo.link).searchParams.get('token') ?? '';
}

describe('cadastro e confirmação de e-mail', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let cadastrar: CadastrarUsuarioCasoDeUso;
  let confirmar: ConfirmarEmailCasoDeUso;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    cadastrar = kit.modulo.get(CadastrarUsuarioCasoDeUso);
    confirmar = kit.modulo.get(ConfirmarEmailCasoDeUso);
  });

  it('cria o usuário, a sessão e enfileira o e-mail de confirmação (sem organização ainda)', async () => {
    const { usuarioId, tokenSessao } = await cadastrar.executar(ENTRADA);

    const usuario = falsos.usuarios.porId.get(usuarioId);
    expect(usuario?.email).toBe('maria@exemplo.com.br');
    expect(usuario?.senhaHash).toBe('hash:v1:senha-forte-de-teste');
    expect(usuario?.ehEmailConfirmado()).toBe(false);
    expect(falsos.robo.chamadas).toEqual([{ token: 'token-ok', acaoEsperada: 'cadastro' }]);
    expect(falsos.organizacoes.criadas).toHaveLength(0);
    expect(tokenSessao).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(falsos.sessoes.doUsuario(usuarioId)).toHaveLength(1);

    const [email] = falsos.emails.enviados;
    expect(email).toMatchObject({ modelo: 'CONFIRMACAO_EMAIL', para: 'maria@exemplo.com.br' });
    expect(email?.modelo === 'CONFIRMACAO_EMAIL' && email.link).toMatch(
      /^http:\/\/localhost:5180\/confirmar-email\?token=/,
    );
    // Só o hash do token fica guardado.
    const token = tokenDoUltimoEmail(falsos);
    expect(falsos.tokens.itens[0]?.hash).toBe(falsos.geradorToken.hash(token));
    expect(falsos.tokens.itens[0]?.expiraEm.getTime()).toBe(
      falsos.relogio.agora().getTime() + 86400 * 1000,
    );
  });

  it('recusa sem Turnstile válido antes de validar qualquer campo', async () => {
    falsos.robo.aprova = false;
    expect(await codigoDoErro(cadastrar.executar({ ...ENTRADA, documento: 'x' }))).toBe(
      'IDENTIDADE_ROBO_NAO_CONFIRMADO',
    );
    expect(falsos.usuarios.porId.size).toBe(0);
  });

  it('recusa e-mail já cadastrado com 409', async () => {
    semearUsuario(falsos, { email: 'maria@exemplo.com.br' });
    expect(await codigoDoErro(cadastrar.executar(ENTRADA))).toBe('IDENTIDADE_EMAIL_JA_CADASTRADO');
  });

  it('recusa documento inválido no campo documento', async () => {
    await expect(cadastrar.executar({ ...ENTRADA, documento: '529.982.247-24' })).rejects.toThrow(
      ErroValidacao,
    );
  });

  it('com convite (spec 003): conta confirmada, organização inicial, membro e sessão na organização do convite', async () => {
    const tokenConvite = 'convite|org-convite|maria@exemplo.com.br';
    const { usuarioId, tokenSessao } = await cadastrar.executar({ ...ENTRADA, tokenConvite });
    expect(falsos.usuarios.porId.get(usuarioId)?.estaCompleto()).toBe(true);
    expect(falsos.organizacoes.criadas).toEqual([
      {
        usuarioId,
        nome: 'Maria Souza',
        documentoTipo: 'CPF',
        documentoNumero: '52998224725',
        email: 'maria@exemplo.com.br',
      },
    ]);
    expect(falsos.convites.aceites).toEqual([
      { token: tokenConvite, usuarioId, email: 'maria@exemplo.com.br', ip: ENTRADA.ip },
    ]);
    expect(falsos.emails.enviados).toHaveLength(0);
    const sessao = await falsos.sessoes.buscarPorHash(falsos.geradorToken.hash(tokenSessao));
    expect(sessao?.organizacaoAtivaId).toBe('org-convite');
  });

  it('convite de outro e-mail recusa antes de criar a conta', async () => {
    expect(
      await codigoDoErro(
        cadastrar.executar({
          ...ENTRADA,
          tokenConvite: 'convite|org-convite|outra@exemplo.com.br',
        }),
      ),
    ).toBe('ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE');
    expect(falsos.usuarios.porId.size).toBe(0);
    expect(falsos.organizacoes.criadas).toHaveLength(0);
  });

  it('confirma o e-mail, completa a conta e cria a organização inicial uma vez', async () => {
    const { usuarioId } = await cadastrar.executar(ENTRADA);
    const token = tokenDoUltimoEmail(falsos);

    expect(await confirmar.executar({ token })).toEqual({
      emailConfirmado: true,
      cadastroCompleto: true,
    });
    expect(falsos.usuarios.porId.get(usuarioId)?.ehEmailConfirmado()).toBe(true);
    expect(falsos.organizacoes.criadas).toHaveLength(1);

    // Uso único: o mesmo link de novo responde token inválido.
    expect(await codigoDoErro(confirmar.executar({ token }))).toBe('IDENTIDADE_TOKEN_INVALIDO');
  });

  it('recusa token desconhecido ou vencido sem dizer qual', async () => {
    await cadastrar.executar(ENTRADA);
    const token = tokenDoUltimoEmail(falsos);
    expect(await codigoDoErro(confirmar.executar({ token: 'x'.repeat(43) }))).toBe(
      'IDENTIDADE_TOKEN_INVALIDO',
    );
    falsos.relogio.avancar(86401);
    expect(await codigoDoErro(confirmar.executar({ token }))).toBe('IDENTIDADE_TOKEN_INVALIDO');
  });

  it('recusa token de usuário que não existe mais', async () => {
    const { usuarioId } = await cadastrar.executar(ENTRADA);
    falsos.usuarios.porId.delete(usuarioId);
    expect(await codigoDoErro(confirmar.executar({ token: tokenDoUltimoEmail(falsos) }))).toBe(
      'IDENTIDADE_TOKEN_INVALIDO',
    );
  });

  describe('reenvio da confirmação', () => {
    it('invalida o link anterior e manda outro, até 3 por hora', async () => {
      const reenviar = kit.modulo.get(ReenviarConfirmacaoEmailCasoDeUso);
      const { usuarioId } = await cadastrar.executar(ENTRADA);
      const primeiro = tokenDoUltimoEmail(falsos);

      await reenviar.executar({ usuarioId });
      const segundo = tokenDoUltimoEmail(falsos);
      expect(segundo).not.toBe(primeiro);
      expect(await codigoDoErro(confirmar.executar({ token: primeiro }))).toBe(
        'IDENTIDADE_TOKEN_INVALIDO',
      );

      await reenviar.executar({ usuarioId });
      await reenviar.executar({ usuarioId });
      expect(await codigoDoErro(reenviar.executar({ usuarioId }))).toBe(
        'IDENTIDADE_LIMITE_REENVIO',
      );
      expect(await confirmar.executar({ token: tokenDoUltimoEmail(falsos) })).toMatchObject({
        emailConfirmado: true,
      });
    });

    it('recusa quem já confirmou ou não existe', async () => {
      const reenviar = kit.modulo.get(ReenviarConfirmacaoEmailCasoDeUso);
      const usuario = semearUsuario(falsos);
      expect(await codigoDoErro(reenviar.executar({ usuarioId: usuario.id }))).toBe(
        'IDENTIDADE_EMAIL_JA_CONFIRMADO',
      );
      expect(await codigoDoErro(reenviar.executar({ usuarioId: 'nenhum' }))).toBe(
        'IDENTIDADE_NAO_AUTENTICADO',
      );
    });
  });

  describe('completar cadastro', () => {
    it('grava o documento e cria a organização quando a conta fica completa', async () => {
      const completar = kit.modulo.get(CompletarCadastroCasoDeUso);
      const usuario = semearUsuario(falsos, { documento: null, senha: null });
      await completar.executar({ usuarioId: usuario.id, documento: '11.222.333/0001-81' });
      expect(usuario.documento?.tipo).toBe('CNPJ');
      expect(falsos.organizacoes.criadas[0]).toMatchObject({
        usuarioId: usuario.id,
        documentoTipo: 'CNPJ',
      });
      expect(
        await codigoDoErro(completar.executar({ usuarioId: usuario.id, documento: '52998224725' })),
      ).toBe('IDENTIDADE_CADASTRO_JA_COMPLETO');
    });

    it('sem e-mail confirmado grava o documento mas não cria organização', async () => {
      const completar = kit.modulo.get(CompletarCadastroCasoDeUso);
      const usuario = semearUsuario(falsos, { documento: null, emailConfirmado: false });
      await completar.executar({ usuarioId: usuario.id, documento: '52998224725' });
      expect(falsos.organizacoes.criadas).toHaveLength(0);
      expect(
        await codigoDoErro(completar.executar({ usuarioId: 'nenhum', documento: '52998224725' })),
      ).toBe('IDENTIDADE_NAO_AUTENTICADO');
    });
  });
});
