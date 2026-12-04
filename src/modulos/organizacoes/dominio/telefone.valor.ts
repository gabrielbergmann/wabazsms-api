import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';

const FORMATO_E164_BRASIL = /^\+55\d{10,11}$/;

/** Telefone de contato da organização em E.164 brasileiro: `+55` + DDD + número (RF08). */
export class Telefone {
  private constructor(readonly valor: string) {}

  static criar(bruto: string): Telefone {
    const valor = bruto.trim();
    if (!FORMATO_E164_BRASIL.test(valor)) {
      throw new ErroValidacao([
        {
          campo: 'telefone',
          mensagem: 'Use o formato +55 com DDD e número, só com dígitos (ex.: +5511988887777).',
        },
      ]);
    }
    return new Telefone(valor);
  }
}
