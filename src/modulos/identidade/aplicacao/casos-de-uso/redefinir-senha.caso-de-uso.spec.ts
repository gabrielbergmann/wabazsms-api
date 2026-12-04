import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio, ErroValidacao } from '../../../../compartilhado/dominio/erro-dominio';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';
import { RedefinirSenhaCasoDeUso } from './redefinir-senha.caso-de-uso';
import { SolicitarRedefinicaoSenhaCasoDeUso } from './solicitar-redefinicao-senha.caso-de-uso';

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

function tokenDoUltimoEmail(falsos: FalsosIdentidade): string {
  const ultimo = falsos.emails.enviados.at(-1);
  if (ultimo?.modelo !== 'REDEFINICAO_SENHA') throw new Error('sem e-mail de redefinição');
  return new URL(ultimo.link).searchParams.get('token') ?? '';
}

describe('esqueci a senha e redefinição', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let solicitar: SolicitarRedefinicaoSenhaCasoDeUso;
  let redefinir: RedefinirSenhaCasoDeUso;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    solicitar = kit.modulo.get(SolicitarRedefinicaoSenhaCasoDeUso);
    redefinir = kit.modulo.get(RedefinirSenhaCasoDeUso);
  });

  const pedido = (email: string) => solicitar.executar({ email, tokenTurnstile: 'ok', ip: 'ip' });

  it('não revela se o e-mail existe nem manda e-mail a bloqueado', async () => {
    await pedido('nao@existe.com');
    semearUsuario(falsos, { bloqueado: true });
    await pedido('maria@exemplo.com.br');
    expect(falsos.emails.enviados).toHaveLength(0);
    expect(falsos.robo.chamadas.map((chamada) => chamada.acaoEsperada)).toEqual([
      'redefinicao',
      'redefinicao',
    ]);
  });

  it('recusa sem Turnstile', async () => {
    falsos.robo.aprova = false;
    expect(await codigoDoErro(pedido('maria@exemplo.com.br'))).toBe(
      'IDENTIDADE_ROBO_NAO_CONFIRMADO',
    );
  });

  it('troca a senha, encerra as sessões, zera falhas e avisa por e-mail', async () => {
    const usuario = semearUsuario(falsos);
    await kit.modulo.get(CriarSessaoCasoDeUso).executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: false,
      ip: 'ip',
      agenteUsuario: 'a',
    });
    await falsos.falhas.registrarFalha(falsos.geradorToken.hash(usuario.email));
    await pedido(' Maria@Exemplo.com.br ');
    const token = tokenDoUltimoEmail(falsos);
    expect(falsos.emails.enviados.at(-1)).toMatchObject({
      modelo: 'REDEFINICAO_SENHA',
      para: 'maria@exemplo.com.br',
    });
    expect(falsos.tokens.itens[0]?.expiraEm.getTime()).toBe(
      falsos.relogio.agora().getTime() + 1800 * 1000,
    );

    await redefinir.executar({ token, novaSenha: 'nova-senha-bem-forte' });

    expect(usuario.senhaHash).toBe('hash:v1:nova-senha-bem-forte');
    expect(falsos.sessoes.doUsuario(usuario.id)).toHaveLength(0);
    expect(falsos.falhas.falhas.size).toBe(0);
    expect(falsos.emails.enviados.at(-1)).toMatchObject({ modelo: 'SENHA_ALTERADA' });
    expect(
      await codigoDoErro(redefinir.executar({ token, novaSenha: 'outra-senha-bem-forte' })),
    ).toBe('IDENTIDADE_TOKEN_INVALIDO');
  });

  it('pedido novo invalida o link anterior; link vencido não vale', async () => {
    semearUsuario(falsos);
    await pedido('maria@exemplo.com.br');
    const primeiro = tokenDoUltimoEmail(falsos);
    await pedido('maria@exemplo.com.br');
    const segundo = tokenDoUltimoEmail(falsos);
    expect(
      await codigoDoErro(redefinir.executar({ token: primeiro, novaSenha: 'nova-senha-forte' })),
    ).toBe('IDENTIDADE_TOKEN_INVALIDO');
    falsos.relogio.avancar(1801);
    expect(
      await codigoDoErro(redefinir.executar({ token: segundo, novaSenha: 'nova-senha-forte' })),
    ).toBe('IDENTIDADE_TOKEN_INVALIDO');
  });

  it('aplica a política de senha e recusa usuário bloqueado depois do pedido', async () => {
    const usuario = semearUsuario(falsos);
    await pedido('maria@exemplo.com.br');
    const token = tokenDoUltimoEmail(falsos);
    await expect(redefinir.executar({ token, novaSenha: 'curta' })).rejects.toThrow(ErroValidacao);
    semearUsuario(falsos, { id: usuario.id, bloqueado: true });
    expect(await codigoDoErro(redefinir.executar({ token, novaSenha: 'nova-senha-forte' }))).toBe(
      'IDENTIDADE_TOKEN_INVALIDO',
    );
  });
});
