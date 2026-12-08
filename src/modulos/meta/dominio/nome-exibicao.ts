import { MetaErros } from './meta.erros';

/** Nome de exibição do número na WABA (`verified_name`): 3 a 80 caracteres, sem quebra de linha. */
export class NomeExibicao {
  private constructor(readonly valor: string) {}

  static criar(texto: string): NomeExibicao {
    const valor = texto.trim();
    if (/[\r\n]/.test(valor)) throw MetaErros.nomeExibicaoInvalido('não use quebra de linha');
    if (valor.length < 3 || valor.length > 80) {
      throw MetaErros.nomeExibicaoInvalido('use de 3 a 80 caracteres');
    }
    return new NomeExibicao(valor);
  }
}
