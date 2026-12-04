import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ativarDoisFatores,
  codigoTotp,
  criarKitIdentidade,
  type FalsosIdentidade,
  type KitIdentidade,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { AtivarDoisFatoresCasoDeUso } from './ativar-dois-fatores.caso-de-uso';
import { ConferirCodigoDoisFatoresCasoDeUso } from './conferir-codigo-dois-fatores.caso-de-uso';
import { ConfigurarDoisFatoresCasoDeUso } from './configurar-dois-fatores.caso-de-uso';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';
import { DesativarDoisFatoresCasoDeUso } from './desativar-dois-fatores.caso-de-uso';
import { GerarCodigosRecuperacaoCasoDeUso } from './gerar-codigos-recuperacao.caso-de-uso';

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('verificação em duas etapas', () => {
  let kit: KitIdentidade;
  let falsos: FalsosIdentidade;
  let configurar: ConfigurarDoisFatoresCasoDeUso;
  let ativar: AtivarDoisFatoresCasoDeUso;

  beforeEach(async () => {
    kit = await criarKitIdentidade();
    falsos = kit.falsos;
    configurar = kit.modulo.get(ConfigurarDoisFatoresCasoDeUso);
    ativar = kit.modulo.get(AtivarDoisFatoresCasoDeUso);
  });

  const ativacao = (usuarioId: string, codigo: string, sessaoIdAtual = 'nenhuma') =>
    ativar.executar({ usuarioId, sessaoIdAtual, codigo, ip: '127.0.0.1', agenteUsuario: 'jest' });

  it('configura um segredo de 160 bits, guardado cifrado e pendente', async () => {
    const usuario = semearUsuario(falsos);
    const { segredoBase32, otpauthUri } = await configurar.executar({ usuarioId: usuario.id });
    expect(segredoBase32).toMatch(/^[A-Z2-7]{32}$/);
    expect(otpauthUri).toContain(`secret=${segredoBase32}`);
    expect(otpauthUri).toContain('otpauth://totp/WabazSMS:maria%40exemplo.com.br');
    const fator = falsos.fatores.porUsuario.get(usuario.id);
    expect(fator?.ativadoEm).toBeNull();
    expect(fator?.segredoCifrado).not.toContain(segredoBase32);

    // Reconfigurar antes de ativar troca o segredo e mantém o registro.
    const outro = await configurar.executar({ usuarioId: usuario.id });
    expect(outro.segredoBase32).not.toBe(segredoBase32);
    expect(falsos.fatores.porUsuario.get(usuario.id)?.id).toBe(fator?.id);
  });

  it('ativa com o primeiro código: códigos de recuperação, sessão nova e demais encerradas', async () => {
    const usuario = semearUsuario(falsos);
    const criarSessao = kit.modulo.get(CriarSessaoCasoDeUso);
    const atual = await criarSessao.executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: false,
      organizacaoAtivaId: 'org-a',
      ip: '1.1.1.1',
      agenteUsuario: 'a',
    });
    await criarSessao.executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: false,
      ip: '2.2.2.2',
      agenteUsuario: 'b',
    });
    const { segredoBase32 } = await configurar.executar({ usuarioId: usuario.id });

    const resultado = await ativacao(
      usuario.id,
      codigoTotp(falsos, segredoBase32),
      atual.sessao.id,
    );

    expect(resultado.codigosRecuperacao).toHaveLength(10);
    expect(new Set(resultado.codigosRecuperacao).size).toBe(10);
    expect(falsos.codigos.itens).toHaveLength(10);
    expect(falsos.codigos.itens.every((item) => item.hash.startsWith('hash:'))).toBe(true);
    const sessoes = falsos.sessoes.doUsuario(usuario.id);
    expect(sessoes).toHaveLength(1);
    expect(sessoes[0]?.segundoFatorVerificado).toBe(true);
    expect(sessoes[0]?.organizacaoAtivaId).toBe('org-a');
    expect(sessoes[0]?.hashToken).toBe(falsos.geradorToken.hash(resultado.tokenSessao));
    expect(falsos.auditoria.acoes()).toContain('usuario.dois_fatores_ativado');
    expect(falsos.emails.enviados.at(-1)).toMatchObject({
      modelo: 'DOIS_FATORES_ALTERADO',
      acao: 'ATIVADA',
    });
    expect(await codigoDoErro(configurar.executar({ usuarioId: usuario.id }))).toBe(
      'IDENTIDADE_SEGUNDO_FATOR_JA_ATIVO',
    );
    expect(await codigoDoErro(ativacao(usuario.id, '123456'))).toBe(
      'IDENTIDADE_SEGUNDO_FATOR_JA_ATIVO',
    );
  });

  it('recusa ativar sem configuração, com código errado ou sem usuário', async () => {
    const usuario = semearUsuario(falsos);
    expect(await codigoDoErro(ativacao(usuario.id, '123456'))).toBe(
      'IDENTIDADE_SEGUNDO_FATOR_SEM_CONFIGURACAO',
    );
    const { segredoBase32 } = await configurar.executar({ usuarioId: usuario.id });
    const errado = codigoTotp(falsos, segredoBase32, 5n);
    expect(await codigoDoErro(ativacao(usuario.id, errado))).toBe('IDENTIDADE_CODIGO_2FA_INVALIDO');
    expect(falsos.fatores.porUsuario.get(usuario.id)?.ativadoEm).toBeNull();
    expect(await codigoDoErro(ativacao('nenhum', '123456'))).toBe('IDENTIDADE_NAO_AUTENTICADO');
    expect(await codigoDoErro(configurar.executar({ usuarioId: 'nenhum' }))).toBe(
      'IDENTIDADE_NAO_AUTENTICADO',
    );
  });

  it('o mesmo TOTP não vale duas vezes (anti-reuso do passo)', async () => {
    const usuario = semearUsuario(falsos);
    const { segredoBase32 } = await ativarDoisFatores(kit, usuario.id);
    const conferir = kit.modulo.get(ConferirCodigoDoisFatoresCasoDeUso);
    const codigo = codigoTotp(falsos, segredoBase32);
    expect(await conferir.executar(usuario.id, { codigo })).toBe(true);
    expect(await conferir.executar(usuario.id, { codigo })).toBe(false);
    expect(await conferir.executar(usuario.id, {})).toBe(false);
    expect(await conferir.executar(usuario.id, { codigoRecuperacao: 'formato-ruim' })).toBe(false);
    expect(await conferir.executar(usuario.id, { codigoRecuperacao: 'AAAAA-AAAAA' })).toBe(false);
  });

  it('pendente (não ativado) não confere código', async () => {
    const usuario = semearUsuario(falsos);
    const { segredoBase32 } = await configurar.executar({ usuarioId: usuario.id });
    const conferir = kit.modulo.get(ConferirCodigoDoisFatoresCasoDeUso);
    expect(await conferir.executar(usuario.id, { codigo: codigoTotp(falsos, segredoBase32) })).toBe(
      false,
    );
    expect(await conferir.executar(usuario.id, { codigoRecuperacao: 'AAAAA-AAAAA' })).toBe(false);
  });

  it('desativa com TOTP ou código de recuperação, apagando segredo e códigos', async () => {
    const desativar = kit.modulo.get(DesativarDoisFatoresCasoDeUso);
    const usuario = semearUsuario(falsos);
    const { segredoBase32 } = await ativarDoisFatores(kit, usuario.id);

    expect(
      await codigoDoErro(desativar.executar({ usuarioId: usuario.id, ip: 'ip', codigo: '000000' })),
    ).toBe('IDENTIDADE_CODIGO_2FA_INVALIDO');
    await desativar.executar({
      usuarioId: usuario.id,
      ip: 'ip',
      codigo: codigoTotp(falsos, segredoBase32),
    });
    expect(falsos.fatores.porUsuario.has(usuario.id)).toBe(false);
    expect(falsos.codigos.itens).toHaveLength(0);
    expect(falsos.auditoria.acoes()).toContain('usuario.dois_fatores_desativado');
    expect(falsos.emails.enviados.at(-1)).toMatchObject({ acao: 'DESATIVADA' });
    expect(
      await codigoDoErro(desativar.executar({ usuarioId: usuario.id, ip: 'ip', codigo: '000000' })),
    ).toBe('IDENTIDADE_SEGUNDO_FATOR_INATIVO');
    expect(
      await codigoDoErro(desativar.executar({ usuarioId: 'nenhum', ip: 'ip', codigo: '000000' })),
    ).toBe('IDENTIDADE_NAO_AUTENTICADO');

    const outro = semearUsuario(falsos, { email: 'outro@exemplo.com' });
    const { codigosRecuperacao } = await ativarDoisFatores(kit, outro.id);
    await desativar.executar({
      usuarioId: outro.id,
      ip: 'ip',
      codigoRecuperacao: codigosRecuperacao[3] ?? '',
    });
    expect(falsos.fatores.porUsuario.has(outro.id)).toBe(false);
  });

  it('gera 10 códigos novos e invalida os anteriores', async () => {
    const gerar = kit.modulo.get(GerarCodigosRecuperacaoCasoDeUso);
    const conferir = kit.modulo.get(ConferirCodigoDoisFatoresCasoDeUso);
    const usuario = semearUsuario(falsos);
    const { segredoBase32, codigosRecuperacao } = await ativarDoisFatores(kit, usuario.id);

    const novos = await gerar.executar({
      usuarioId: usuario.id,
      codigo: codigoTotp(falsos, segredoBase32),
      ip: 'ip',
    });
    expect(novos).toHaveLength(10);
    expect(falsos.emails.enviados.at(-1)).toMatchObject({ acao: 'CODIGOS_GERADOS' });
    expect(falsos.auditoria.acoes()).toContain('usuario.codigos_recuperacao_gerados');
    expect(await conferir.executar(usuario.id, { codigoRecuperacao: codigosRecuperacao[0] })).toBe(
      false,
    );
    expect(await conferir.executar(usuario.id, { codigoRecuperacao: novos[0] })).toBe(true);

    expect(
      await codigoDoErro(gerar.executar({ usuarioId: usuario.id, codigo: '000000', ip: 'ip' })),
    ).toBe('IDENTIDADE_CODIGO_2FA_INVALIDO');
    const semFator = semearUsuario(falsos, { email: 'sem@fator.com' });
    expect(
      await codigoDoErro(gerar.executar({ usuarioId: semFator.id, codigo: '000000', ip: 'ip' })),
    ).toBe('IDENTIDADE_SEGUNDO_FATOR_INATIVO');
    expect(
      await codigoDoErro(gerar.executar({ usuarioId: 'nenhum', codigo: '000000', ip: 'ip' })),
    ).toBe('IDENTIDADE_NAO_AUTENTICADO');
  });
});
