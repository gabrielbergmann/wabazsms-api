import { describe, expect, it } from '@jest/globals';
import {
  ehPermissao,
  ehPermissaoOrganizacao,
  ehPermissaoPlataforma,
  escopoDaPermissao,
  PERMISSOES,
} from '../../../compartilhado/dominio/permissoes';
import {
  avaliarPermissao,
  CATALOGO_PERMISSOES,
  calcularAcesso,
  ehSegundoFatorCumprido,
} from './catalogo-permissoes';

const COM_2FA = { doisFatoresAtivo: true, segundoFatorVerificado: true };
const SEM_2FA = { doisFatoresAtivo: false, segundoFatorVerificado: false };

describe('catálogo de permissões (contrato da spec 003)', () => {
  it('tem as 16 permissões da tabela, com escopo, perfis e 2FA', () => {
    const resumo = Object.fromEntries(
      Object.entries(CATALOGO_PERMISSOES).map(([nome, definicao]) => [
        nome,
        `${definicao.escopo} ${[...definicao.perfis].join(',')} ${definicao.exigeSegundoFator ? '2FA' : '-'}`,
      ]),
    );
    expect(resumo).toEqual({
      'organizacao:ler': 'ORGANIZACAO ADMIN,OPERADOR,FINANCEIRO -',
      'organizacao:editar': 'ORGANIZACAO ADMIN 2FA',
      'equipe:gerenciar': 'ORGANIZACAO ADMIN 2FA',
      'pedidos:criar': 'ORGANIZACAO ADMIN,OPERADOR -',
      'pedidos:ler': 'ORGANIZACAO ADMIN,OPERADOR,FINANCEIRO -',
      'carteira:ler-saldo': 'ORGANIZACAO ADMIN,OPERADOR,FINANCEIRO -',
      'carteira:recarregar': 'ORGANIZACAO ADMIN,FINANCEIRO -',
      'carteira:ler-extrato': 'ORGANIZACAO ADMIN,FINANCEIRO -',
      'landings:gerenciar': 'ORGANIZACAO ADMIN,OPERADOR -',
      'meta:ler': 'ORGANIZACAO ADMIN,OPERADOR -',
      'meta:gerenciar': 'ORGANIZACAO ADMIN 2FA',
      'integracoes:gerenciar': 'ORGANIZACAO ADMIN 2FA',
      'plataforma:ler': 'PLATAFORMA SUPER_ADMIN,SUPORTE 2FA',
      'plataforma:configurar': 'PLATAFORMA SUPER_ADMIN 2FA',
      'plataforma:financeiro': 'PLATAFORMA SUPER_ADMIN 2FA',
      'plataforma:moderar': 'PLATAFORMA SUPER_ADMIN 2FA',
    });
    expect(PERMISSOES).toHaveLength(16);
    for (const permissao of PERMISSOES) {
      expect(CATALOGO_PERMISSOES[permissao].escopo).toBe(escopoDaPermissao(permissao));
    }
  });

  it('reconhece nomes e escopos', () => {
    expect(ehPermissao('pedidos:criar')).toBe(true);
    expect(ehPermissao('pedidos:apagar')).toBe(false);
    expect(ehPermissaoPlataforma('plataforma:ler')).toBe(true);
    expect(ehPermissaoOrganizacao('plataforma:ler')).toBe(false);
    expect(ehPermissaoOrganizacao('meta:ler')).toBe(true);
  });

  it('segundo fator só conta com 2FA ativa e sessão verificada', () => {
    expect(ehSegundoFatorCumprido(COM_2FA)).toBe(true);
    expect(ehSegundoFatorCumprido({ doisFatoresAtivo: true, segundoFatorVerificado: false })).toBe(
      false,
    );
    expect(ehSegundoFatorCumprido({ doisFatoresAtivo: false, segundoFatorVerificado: true })).toBe(
      false,
    );
  });

  it('avalia perfil, ausência de perfil e 2FA', () => {
    expect(avaliarPermissao('pedidos:criar', 'OPERADOR', SEM_2FA)).toBeNull();
    expect(avaliarPermissao('pedidos:criar', 'FINANCEIRO', SEM_2FA)).toBe('ACESSO_NEGADO');
    expect(avaliarPermissao('pedidos:criar', null, COM_2FA)).toBe('ACESSO_NEGADO');
    expect(avaliarPermissao('equipe:gerenciar', 'ADMIN', SEM_2FA)).toBe(
      'ACESSO_SEGUNDO_FATOR_OBRIGATORIO',
    );
    expect(avaliarPermissao('equipe:gerenciar', 'ADMIN', COM_2FA)).toBeNull();
    // Perfil da organização não vale para permissão da plataforma, e vice-versa.
    expect(avaliarPermissao('plataforma:ler', 'ADMIN', COM_2FA)).toBe('ACESSO_NEGADO');
    expect(avaliarPermissao('organizacao:ler', 'SUPER_ADMIN', COM_2FA)).toBe('ACESSO_NEGADO');
    expect(avaliarPermissao('plataforma:ler', 'SUPORTE', COM_2FA)).toBeNull();
  });

  it('calcula as permissões utilizáveis e o aviso de 2FA (RF06)', () => {
    expect(calcularAcesso(null, COM_2FA)).toEqual({ permissoes: [], exigeSegundoFator: false });
    expect(calcularAcesso('ADMIN', SEM_2FA)).toEqual({
      permissoes: [
        'organizacao:ler',
        'pedidos:criar',
        'pedidos:ler',
        'carteira:ler-saldo',
        'carteira:recarregar',
        'carteira:ler-extrato',
        'landings:gerenciar',
        'meta:ler',
      ],
      exigeSegundoFator: true,
    });
    expect(calcularAcesso('ADMIN', COM_2FA).permissoes).toHaveLength(12);
    expect(calcularAcesso('ADMIN', COM_2FA).exigeSegundoFator).toBe(false);
    expect(calcularAcesso('OPERADOR', SEM_2FA).exigeSegundoFator).toBe(false);
    expect(calcularAcesso('SUPER_ADMIN', SEM_2FA)).toEqual({
      permissoes: [],
      exigeSegundoFator: true,
    });
    expect(calcularAcesso('SUPORTE', COM_2FA).permissoes).toEqual(['plataforma:ler']);
  });
});
