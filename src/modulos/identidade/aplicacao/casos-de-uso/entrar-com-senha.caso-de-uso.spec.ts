import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ativarDoisFatores,
  codigoTotp,
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  SENHA_VALIDA,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { EntrarComSenhaCasoDeUso } from './entrar-com-senha.caso-de-uso';
import { VerificarSegundoFatorLoginCasoDeUso } from './verificar-segundo-fator-login.caso-de-uso';

const BASE = { tokenTurnstile: 'ok', ip: '203.0.113.10', agenteUsuario: 'jest' };

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('login com senha e segundo fator', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let entrar: EntrarComSenhaCasoDeUso;
  let segundoFator: VerificarSegundoFatorLoginCasoDeUso;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    entrar = kit.modulo.get(EntrarComSenhaCasoDeUso);
    segundoFator = kit.modulo.get(VerificarSegundoFatorLoginCasoDeUso);
  });

  it('sem 2FA cria a sessão nova e registra o login', async () => {
    const usuario = semearUsuario(falsos);
    const resultado = await entrar.executar({
      ...BASE,
      email: ' MARIA@exemplo.com.br',
      senha: SENHA_VALIDA,
    });
    expect(resultado.resultado).toBe('AUTENTICADO');
    expect(falsos.robo.chamadas[0]?.acaoEsperada).toBe('login');
    expect(usuario.ultimoLoginEm).toEqual(falsos.relogio.agora());
    const [sessao] = falsos.sessoes.doUsuario(usuario.id);
    expect(sessao?.segundoFatorVerificado).toBe(false);
    expect(resultado.resultado === 'AUTENTICADO' && resultado.sessaoId).toBe(sessao?.id);
  });

  it('senha errada e e-mail desconhecido respondem igual e contam falha', async () => {
    semearUsuario(falsos);
    const errada = entrar.executar({ ...BASE, email: 'maria@exemplo.com.br', senha: 'outra' });
    expect(await codigoDoErro(errada)).toBe('IDENTIDADE_CREDENCIAIS_INVALIDAS');
    const desconhecido = entrar.executar({ ...BASE, email: 'nao@existe.com', senha: 'x' });
    expect(await codigoDoErro(desconhecido)).toBe('IDENTIDADE_CREDENCIAIS_INVALIDAS');
    expect(falsos.falhas.falhas.get(falsos.geradorToken.hash('maria@exemplo.com.br'))).toBe(1);
    expect(falsos.falhas.falhas.get(falsos.geradorToken.hash('nao@existe.com'))).toBe(1);
  });

  it('e-mail inexistente também roda a verificação de hash (tempo igual, RF16)', async () => {
    const verificacoes: string[] = [];
    const original = falsos.hasher.verificar.bind(falsos.hasher);
    falsos.hasher.verificar = (hash, texto) => {
      verificacoes.push(hash);
      return original(hash, texto);
    };
    const promessa = entrar.executar({ ...BASE, email: 'nao@existe.com', senha: 'qualquer' });
    expect(await codigoDoErro(promessa)).toBe('IDENTIDADE_CREDENCIAIS_INVALIDAS');
    expect(verificacoes).toHaveLength(1);
    expect(verificacoes[0]).toMatch(/^hash:/);
  });

  it('conta criada pelo Google, sem senha, não entra por senha', async () => {
    semearUsuario(falsos, { senha: null });
    expect(
      await codigoDoErro(entrar.executar({ ...BASE, email: 'maria@exemplo.com.br', senha: 'x' })),
    ).toBe('IDENTIDADE_CREDENCIAIS_INVALIDAS');
  });

  it('bloqueia a conta por 15 min depois de 10 falhas, mesmo com a senha certa', async () => {
    semearUsuario(falsos);
    for (let tentativa = 0; tentativa < 10; tentativa++) {
      await codigoDoErro(entrar.executar({ ...BASE, email: 'maria@exemplo.com.br', senha: 'x' }));
    }
    const certa = entrar.executar({ ...BASE, email: 'maria@exemplo.com.br', senha: SENHA_VALIDA });
    expect(await codigoDoErro(certa)).toBe('IDENTIDADE_LOGIN_BLOQUEADO_TEMPORARIAMENTE');
  });

  it('sucesso zera o contador de falhas', async () => {
    semearUsuario(falsos);
    await codigoDoErro(entrar.executar({ ...BASE, email: 'maria@exemplo.com.br', senha: 'x' }));
    await entrar.executar({ ...BASE, email: 'maria@exemplo.com.br', senha: SENHA_VALIDA });
    expect(falsos.falhas.falhas.size).toBe(0);
  });

  it('usuário bloqueado recebe 403 depois da senha certa', async () => {
    semearUsuario(falsos, { bloqueado: true });
    const promessa = entrar.executar({
      ...BASE,
      email: 'maria@exemplo.com.br',
      senha: SENHA_VALIDA,
    });
    expect(await codigoDoErro(promessa)).toBe('IDENTIDADE_USUARIO_BLOQUEADO');
  });

  it('Turnstile recusado responde 403 sem consultar o usuário', async () => {
    falsos.robo.aprova = false;
    const promessa = entrar.executar({
      ...BASE,
      email: 'maria@exemplo.com.br',
      senha: SENHA_VALIDA,
    });
    expect(await codigoDoErro(promessa)).toBe('IDENTIDADE_ROBO_NAO_CONFIRMADO');
  });

  it('refaz o hash quando os parâmetros do argon2 mudaram', async () => {
    const usuario = semearUsuario(falsos);
    falsos.hasher.parametros = 'v2';
    await entrar.executar({ ...BASE, email: 'maria@exemplo.com.br', senha: SENHA_VALIDA });
    expect(usuario.senhaHash).toBe(`hash:v2:${SENHA_VALIDA}`);
  });

  describe('com 2FA ativa', () => {
    it('cria o desafio em vez da sessão e conclui com o TOTP', async () => {
      const usuario = semearUsuario(falsos);
      const { segredoBase32 } = await ativarDoisFatores(kit, usuario.id);
      falsos.sessoes.porHash.clear();

      const resultado = await entrar.executar({
        ...BASE,
        email: 'maria@exemplo.com.br',
        senha: SENHA_VALIDA,
      });
      if (resultado.resultado !== 'SEGUNDO_FATOR_EXIGIDO') throw new Error('esperava desafio');
      expect(falsos.sessoes.doUsuario(usuario.id)).toHaveLength(0);

      const concluido = await segundoFator.executar({
        ...BASE,
        tokenDesafio: resultado.tokenDesafio,
        codigo: codigoTotp(falsos, segredoBase32),
      });
      expect(concluido.retorno).toBeNull();
      const [sessao] = falsos.sessoes.doUsuario(usuario.id);
      expect(sessao?.segundoFatorVerificado).toBe(true);
      expect(sessao?.hashToken).toBe(falsos.geradorToken.hash(concluido.tokenSessao));
      // Desafio é de uso único.
      expect(
        await codigoDoErro(
          segundoFator.executar({
            ...BASE,
            tokenDesafio: resultado.tokenDesafio,
            codigo: codigoTotp(falsos, segredoBase32, 1n),
          }),
        ),
      ).toBe('IDENTIDADE_DESAFIO_INVALIDO');
    });

    it('esgota o desafio no quinto erro', async () => {
      const usuario = semearUsuario(falsos);
      const { segredoBase32 } = await ativarDoisFatores(kit, usuario.id);
      const resultado = await entrar.executar({
        ...BASE,
        email: 'maria@exemplo.com.br',
        senha: SENHA_VALIDA,
      });
      if (resultado.resultado !== 'SEGUNDO_FATOR_EXIGIDO') throw new Error('esperava desafio');
      const certo = codigoTotp(falsos, segredoBase32);
      const errado = certo === '000000' ? '000001' : '000000';
      for (let erro = 0; erro < 5; erro++) {
        expect(
          await codigoDoErro(
            segundoFator.executar({
              ...BASE,
              tokenDesafio: resultado.tokenDesafio,
              codigo: errado,
            }),
          ),
        ).toBe('IDENTIDADE_CODIGO_2FA_INVALIDO');
      }
      expect(
        await codigoDoErro(
          segundoFator.executar({ ...BASE, tokenDesafio: resultado.tokenDesafio, codigo: certo }),
        ),
      ).toBe('IDENTIDADE_DESAFIO_INVALIDO');
    });

    it('aceita código de recuperação uma única vez', async () => {
      const usuario = semearUsuario(falsos);
      const { codigosRecuperacao } = await ativarDoisFatores(kit, usuario.id);
      const codigoRecuperacao = (codigosRecuperacao[0] ?? '').toLowerCase().replace('-', '');

      const primeiro = await entrar.executar({
        ...BASE,
        email: 'maria@exemplo.com.br',
        senha: SENHA_VALIDA,
      });
      if (primeiro.resultado !== 'SEGUNDO_FATOR_EXIGIDO') throw new Error('esperava desafio');
      await segundoFator.executar({
        ...BASE,
        tokenDesafio: primeiro.tokenDesafio,
        codigoRecuperacao,
      });

      const segundo = await entrar.executar({
        ...BASE,
        email: 'maria@exemplo.com.br',
        senha: SENHA_VALIDA,
      });
      if (segundo.resultado !== 'SEGUNDO_FATOR_EXIGIDO') throw new Error('esperava desafio');
      expect(
        await codigoDoErro(
          segundoFator.executar({ ...BASE, tokenDesafio: segundo.tokenDesafio, codigoRecuperacao }),
        ),
      ).toBe('IDENTIDADE_CODIGO_2FA_INVALIDO');
    });

    it('sem cookie de desafio, ou desafio de usuário apagado, responde desafio inválido', async () => {
      expect(
        await codigoDoErro(
          segundoFator.executar({ ...BASE, tokenDesafio: undefined, codigo: '1' }),
        ),
      ).toBe('IDENTIDADE_DESAFIO_INVALIDO');
      const usuario = semearUsuario(falsos);
      await ativarDoisFatores(kit, usuario.id);
      const resultado = await entrar.executar({
        ...BASE,
        email: 'maria@exemplo.com.br',
        senha: SENHA_VALIDA,
      });
      if (resultado.resultado !== 'SEGUNDO_FATOR_EXIGIDO') throw new Error('esperava desafio');
      falsos.usuarios.porId.delete(usuario.id);
      expect(
        await codigoDoErro(
          segundoFator.executar({
            ...BASE,
            tokenDesafio: resultado.tokenDesafio,
            codigo: '123456',
          }),
        ),
      ).toBe('IDENTIDADE_DESAFIO_INVALIDO');
    });

    it('usuário bloqueado durante o desafio não recebe sessão', async () => {
      const usuario = semearUsuario(falsos);
      const { segredoBase32 } = await ativarDoisFatores(kit, usuario.id);
      const resultado = await entrar.executar({
        ...BASE,
        email: 'maria@exemplo.com.br',
        senha: SENHA_VALIDA,
      });
      if (resultado.resultado !== 'SEGUNDO_FATOR_EXIGIDO') throw new Error('esperava desafio');
      semearUsuario(falsos, { id: usuario.id, bloqueado: true });
      expect(
        await codigoDoErro(
          segundoFator.executar({
            ...BASE,
            tokenDesafio: resultado.tokenDesafio,
            codigo: codigoTotp(falsos, segredoBase32),
          }),
        ),
      ).toBe('IDENTIDADE_USUARIO_BLOQUEADO');
    });
  });
});
