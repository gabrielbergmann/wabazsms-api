import { IdentidadeErros } from './identidade.erros';

export const SENHA_TAMANHO_MINIMO = 12;
export const SENHA_TAMANHO_MAXIMO = 128;

/**
 * Política de senha (ASVS 2): de 12 a 128 caracteres e diferente do e-mail, sem regra de
 * composição. Guarda o texto só até virar hash.
 */
export class Senha {
  private constructor(readonly texto: string) {}

  static criar(texto: string, email: string): Senha {
    // Conta caracteres (pontos de código), não unidades UTF-16.
    const tamanho = Array.from(texto).length;
    if (tamanho < SENHA_TAMANHO_MINIMO) throw IdentidadeErros.senhaCurta(SENHA_TAMANHO_MINIMO);
    if (tamanho > SENHA_TAMANHO_MAXIMO) throw IdentidadeErros.senhaLonga(SENHA_TAMANHO_MAXIMO);
    if (texto.trim().toLowerCase() === email.trim().toLowerCase()) {
      throw IdentidadeErros.senhaIgualEmail();
    }
    return new Senha(texto);
  }
}
