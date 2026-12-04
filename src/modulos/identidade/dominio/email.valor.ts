import { IdentidadeErros } from './identidade.erros';

const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TAMANHO_MAXIMO = 254;

/** E-mail normalizado (sem espaços nas pontas, minúsculas). */
export class Email {
  private constructor(readonly valor: string) {}

  static criar(bruto: string): Email {
    const valor = bruto.trim().toLowerCase();
    if (valor.length > TAMANHO_MAXIMO || !FORMATO_EMAIL.test(valor)) {
      throw IdentidadeErros.emailInvalido();
    }
    return new Email(valor);
  }
}
