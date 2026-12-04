import { describe, expect, it } from '@jest/globals';
import { ErroValidacao } from './erro-dominio';
import { Documento } from './documento.valor';

function erroDe(bruto: string): ErroValidacao {
  try {
    Documento.criar(bruto);
  } catch (erro) {
    if (erro instanceof ErroValidacao) return erro;
    throw erro;
  }
  throw new Error('deveria recusar');
}

describe('Documento', () => {
  it('aceita CPF com ou sem mascara e guarda so os digitos', () => {
    const cpf = Documento.criar('529.982.247-25');
    expect(cpf.tipo).toBe('CPF');
    expect(cpf.numero).toBe('52998224725');
    expect(Documento.criar('52998224725').numero).toBe('52998224725');
    expect(cpf.mascarado()).toBe('***.982.247-**');
  });

  it('aceita CNPJ com ou sem mascara', () => {
    const cnpj = Documento.criar('11.222.333/0001-81');
    expect(cnpj.tipo).toBe('CNPJ');
    expect(cnpj.numero).toBe('11222333000181');
    expect(cnpj.mascarado()).toBe('**.***.333/0001-**');
  });

  it.each([
    ['digito do CPF errado', '529.982.247-24'],
    ['segundo digito do CPF errado', '52998224715'],
    ['digito do CNPJ errado', '11.222.333/0001-82'],
    ['segundo digito do CNPJ errado', '11222333000171'],
    ['sequencia repetida de CPF', '111.111.111-11'],
    ['sequencia repetida de CNPJ', '00000000000000'],
    ['tamanho errado', '1234567890'],
    ['vazio', ''],
  ])('recusa %s com erro no campo documento', (_caso, bruto) => {
    const erro = erroDe(bruto);
    expect(erro.erros).toEqual([
      { campo: 'documento', mensagem: 'Confira o CPF ou CNPJ: os dígitos não batem.' },
    ]);
  });

  it('aceita os exemplos dos critérios de aceitação', () => {
    expect(Documento.criar('529.982.247-25').numero).toBe('52998224725');
    expect(Documento.criar('11.444.777/0001-61').numero).toBe('11444777000161');
    expect(erroDe('123').erros[0]?.campo).toBe('documento');
  });

  it('aceita CPF cujo resto da soma da digito zero', () => {
    expect(Documento.criar('98765432100').numero).toBe('98765432100');
  });

  it('reconstitui sem validar de novo', () => {
    const documento = Documento.reconstituir('CNPJ', '11222333000181');
    expect(documento.tipo).toBe('CNPJ');
    expect(documento.numero).toBe('11222333000181');
  });
});
