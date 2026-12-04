import { describe, expect, it } from '@jest/globals';
import { ErroDominio, ErroValidacao } from './erro-dominio';

describe('ErroDominio', () => {
  it('guarda codigo, tipo, mensagem e contexto vazio por padrao', () => {
    const erro = new ErroDominio({
      codigo: 'TESTE_FALHOU',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Não foi possível.',
    });
    expect(erro).toBeInstanceOf(Error);
    expect(erro.message).toBe('TESTE_FALHOU');
    expect(erro.name).toBe('ErroDominio');
    expect(erro.contexto).toEqual({});
    expect(erro.extensoes).toEqual({});
  });

  it('guarda as extensoes publicas do Problem Details', () => {
    const erro = new ErroDominio({
      codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Saldo insuficiente.',
      extensoes: { faltaCentavos: 350 },
    });
    expect(erro.extensoes).toEqual({ faltaCentavos: 350 });
  });

  it('erro de validacao lista os campos sem os valores', () => {
    const erro = new ErroValidacao([{ campo: 'nivel', mensagem: 'Opção inválida' }]);
    expect(erro.codigo).toBe('VALIDACAO_ENTRADA_INVALIDA');
    expect(erro.tipo).toBe('VALIDACAO');
    expect(erro.erros).toHaveLength(1);
    expect(erro.contexto).toEqual({ campos: ['nivel'] });
  });
});
