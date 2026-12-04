import { describe, expect, it } from '@jest/globals';
import { ErroParametroEmail, renderizarEmail } from './modelos-email';

describe('modelos de e-mail', () => {
  it('confirmação traz o link no HTML (escapado) e no texto', () => {
    const email = renderizarEmail('CONFIRMACAO_EMAIL', {
      nome: 'Ana <b>',
      link: 'http://localhost:5180/confirmar-email?token=abc&x=1',
    });
    expect(email.assunto).toBe('Confirme o seu e-mail no WabazSMS');
    expect(email.tipo).toBe('confirmacao_email');
    expect(email.html).toContain('Olá, Ana &lt;b&gt;.');
    expect(email.html).toContain('href="http://localhost:5180/confirmar-email?token=abc&amp;x=1"');
    expect(email.texto).toContain(
      'Confirmar e-mail: http://localhost:5180/confirmar-email?token=abc&x=1',
    );
  });

  it('redefinição, senha alterada e 2FA', () => {
    expect(
      renderizarEmail('REDEFINICAO_SENHA', { nome: 'Ana', link: 'http://app/redefinir' }).texto,
    ).toContain('Redefinir senha: http://app/redefinir');
    expect(renderizarEmail('SENHA_ALTERADA', { nome: 'Ana' }).assunto).toContain('alterada');
    for (const acao of ['ATIVADA', 'DESATIVADA', 'CODIGOS_GERADOS']) {
      expect(renderizarEmail('DOIS_FATORES_ALTERADO', { nome: 'Ana', acao }).tipo).toBe(
        'dois_fatores_alterado',
      );
    }
  });

  it('recusa parâmetro ausente ou ação desconhecida', () => {
    expect(() => renderizarEmail('SENHA_ALTERADA', {})).toThrow(ErroParametroEmail);
    expect(() => renderizarEmail('CONFIRMACAO_EMAIL', { nome: 'Ana' })).toThrow('link');
    expect(() => renderizarEmail('DOIS_FATORES_ALTERADO', { nome: 'Ana', acao: 'X' })).toThrow(
      'acao',
    );
  });

  it('convite traz organização, perfil em português, validade e link', () => {
    const parametros = {
      convidadoPor: 'Ana',
      organizacao: 'Loja <X>',
      perfil: 'OPERADOR',
      validade: '10/12/2026 às 09:00 (horário de Brasília)',
      link: 'http://localhost:5180/convites/aceitar?token=abc',
    };
    const email = renderizarEmail('CONVITE', parametros);
    expect(email.assunto).toBe('Você foi convidado para Loja <X> no WabazSMS');
    expect(email.tipo).toBe('convite');
    expect(email.html).toContain('Loja &lt;X&gt;');
    expect(email.texto).toContain('com o perfil Operador');
    expect(email.texto).toContain('10/12/2026 às 09:00');
    expect(email.texto).toContain('Ver convite: http://localhost:5180/convites/aceitar?token=abc');
    expect(() => renderizarEmail('CONVITE', { ...parametros, perfil: 'DONO' })).toThrow('perfil');
  });

  it('recarga confirmada traz valor no assunto, organização, data, saldo e link (spec 004)', () => {
    const email = renderizarEmail('RECARGA_CONFIRMADA', {
      nome: 'Ana',
      valor: 'R$ 50,00',
      organizacao: 'Loja <X>',
      confirmadaEm: '03/12/2026 09:00:00',
      saldoDisponivel: 'R$ 230,00',
      link: 'http://localhost:5180/carteira',
    });
    expect(email.assunto).toBe('Recarga de R$ 50,00 confirmada');
    expect(email.tipo).toBe('recarga_confirmada');
    expect(email.html).toContain('Loja &lt;X&gt;');
    expect(email.texto).toContain('03/12/2026 09:00:00 (horário de Brasília)');
    expect(email.texto).toContain('Saldo disponível agora: R$ 230,00.');
    expect(email.texto).toContain('Ver carteira: http://localhost:5180/carteira');
    expect(() => renderizarEmail('RECARGA_CONFIRMADA', { nome: 'Ana' })).toThrow('valor');
  });
});
