import { ErroValidacao } from './erro-dominio';

export type TipoDocumento = 'CPF' | 'CNPJ';

function digitoVerificador(digitos: string, pesos: readonly number[]): number {
  const soma = pesos.reduce((total, peso, indice) => total + Number(digitos[indice]) * peso, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

function ehSequenciaRepetida(digitos: string): boolean {
  return /^(\d)\1+$/.test(digitos);
}

const PESOS_CPF_1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CPF_2 = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CNPJ_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CNPJ_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

function cpfValido(digitos: string): boolean {
  return (
    digitoVerificador(digitos, PESOS_CPF_1) === Number(digitos[9]) &&
    digitoVerificador(digitos, PESOS_CPF_2) === Number(digitos[10])
  );
}

function cnpjValido(digitos: string): boolean {
  return (
    digitoVerificador(digitos, PESOS_CNPJ_1) === Number(digitos[12]) &&
    digitoVerificador(digitos, PESOS_CNPJ_2) === Number(digitos[13])
  );
}

/**
 * CPF ou CNPJ com dígitos verificadores conferidos (RF-AUT-02). No compartilhado desde a spec
 * 003: identidade (cadastro) e organizações (dados da organização) validam documento. Aceita com ou sem máscara e
 * guarda só os dígitos. Nunca vai para log (RNF-10).
 */
export class Documento {
  private constructor(
    readonly tipo: TipoDocumento,
    readonly numero: string,
  ) {}

  static criar(bruto: string): Documento {
    const digitos = bruto.replace(/\D/g, '');
    if (!ehSequenciaRepetida(digitos)) {
      if (digitos.length === 11 && cpfValido(digitos)) return new Documento('CPF', digitos);
      if (digitos.length === 14 && cnpjValido(digitos)) return new Documento('CNPJ', digitos);
    }
    throw new ErroValidacao([
      { campo: 'documento', mensagem: 'Confira o CPF ou CNPJ: os dígitos não batem.' },
    ]);
  }

  /** Reconstitui um documento já validado (lido do banco). */
  static reconstituir(tipo: TipoDocumento, numero: string): Documento {
    return new Documento(tipo, numero);
  }

  /** Para exibição: `***.456.789-**` ou `**.***.777/0001-**`. */
  mascarado(): string {
    const n = this.numero;
    if (this.tipo === 'CPF') return `***.${n.slice(3, 6)}.${n.slice(6, 9)}-**`;
    return `**.***.${n.slice(5, 8)}/${n.slice(8, 12)}-**`;
  }
}
