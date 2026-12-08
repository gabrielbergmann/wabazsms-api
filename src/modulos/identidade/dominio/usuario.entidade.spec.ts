import { describe, expect, it } from '@jest/globals';
import { Documento } from '../../../compartilhado/dominio/documento.valor';
import { Usuario } from './usuario.entidade';

const AGORA = new Date('2026-12-03T12:00:00Z');
const DEPOIS = new Date('2026-12-03T13:00:00Z');

function novo(emailJaConfirmado: boolean, documento: Documento | null = null): Usuario {
  return Usuario.criar({
    id: 'u1',
    nome: '  Maria Souza ',
    email: 'maria@exemplo.com',
    senhaHash: 'hash',
    documento,
    emailJaConfirmado,
    agora: AGORA,
  });
}

describe('Usuario', () => {
  it('nasce ativo, sem perfil de plataforma e com o nome aparado', () => {
    const usuario = novo(false);
    expect(usuario.nome).toBe('Maria Souza');
    expect(usuario.status).toBe('ATIVO');
    expect(usuario.perfilPlataforma).toBeNull();
    expect(usuario.podeEntrar()).toBe(true);
    expect(usuario.temSenha()).toBe(true);
    expect(usuario.ehEmailConfirmado()).toBe(false);
    expect(usuario.criadoEm).toBe(AGORA);
    expect(usuario.ultimoLoginEm).toBeNull();
  });

  it('fica completo com e-mail confirmado e documento, avisando so na primeira vez', () => {
    const usuario = novo(false, Documento.criar('52998224725'));
    expect(usuario.estaCompleto()).toBe(false);
    expect(usuario.confirmarEmail(DEPOIS)).toBe(true);
    expect(usuario.emailConfirmadoEm).toBe(DEPOIS);
    expect(usuario.confirmarEmail(DEPOIS)).toBe(false);
  });

  it('completar cadastro depois da confirmacao deixa a conta completa', () => {
    const usuario = novo(true);
    expect(usuario.emailConfirmadoEm).toBe(AGORA);
    expect(usuario.estaCompleto()).toBe(false);
    expect(usuario.completarCadastro(Documento.criar('11222333000181'), DEPOIS)).toBe(true);
    expect(usuario.documento?.tipo).toBe('CNPJ');
    expect(usuario.atualizadoEm).toBe(DEPOIS);
  });

  it('troca senha, registra login e define perfil de plataforma', () => {
    const usuario = novo(true);
    usuario.trocarSenha('novo-hash', DEPOIS);
    usuario.registrarLogin(DEPOIS);
    usuario.definirPerfilPlataforma('SUPER_ADMIN', DEPOIS);
    expect(usuario.senhaHash).toBe('novo-hash');
    expect(usuario.ultimoLoginEm).toBe(DEPOIS);
    expect(usuario.perfilPlataforma).toBe('SUPER_ADMIN');
  });

  it('usuario bloqueado nao entra', () => {
    const usuario = Usuario.reconstituir({
      id: 'u2',
      nome: 'Bloqueado',
      email: 'b@x.com',
      senhaHash: null,
      documento: null,
      emailConfirmadoEm: null,
      status: 'BLOQUEADO',
      perfilPlataforma: null,
      criadoEm: AGORA,
      atualizadoEm: AGORA,
      ultimoLoginEm: null,
      bloqueadoEm: AGORA,
      bloqueioMotivo: 'Fraude confirmada',
    });
    expect(usuario.podeEntrar()).toBe(false);
    expect(usuario.temSenha()).toBe(false);
  });

  it('spec 010: bloqueia e desbloqueia uma vez, com motivo e horário', () => {
    const usuario = Usuario.reconstituir({
      id: 'u3',
      nome: 'Alvo',
      email: 'a@x.com',
      senhaHash: null,
      documento: null,
      emailConfirmadoEm: null,
      status: 'ATIVO',
      perfilPlataforma: null,
      criadoEm: AGORA,
      atualizadoEm: AGORA,
      ultimoLoginEm: null,
      bloqueadoEm: null,
      bloqueioMotivo: null,
    });
    const depois = new Date(AGORA.getTime() + 1000);
    expect(usuario.bloquear('Fraude confirmada', depois)).toBe(true);
    expect(usuario.bloquear('De novo', depois)).toBe(false);
    expect([usuario.status, usuario.bloqueadoEm, usuario.bloqueioMotivo]).toEqual([
      'BLOQUEADO',
      depois,
      'Fraude confirmada',
    ]);
    expect(usuario.desbloquear(depois)).toBe(true);
    expect(usuario.desbloquear(depois)).toBe(false);
    expect([usuario.status, usuario.bloqueadoEm, usuario.bloqueioMotivo]).toEqual([
      'ATIVO',
      null,
      null,
    ]);
  });
});
