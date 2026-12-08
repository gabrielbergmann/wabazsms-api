/**
 * Categoria do erro. O filtro de Problem Details escolhe o status HTTP a partir dela
 * (ADR-001.4 da spec 001): VALIDACAO 400, NAO_AUTENTICADO 401, PROIBIDO 403,
 * NAO_ENCONTRADO 404, CONFLITO 409, REGRA_NEGOCIO 422, LIMITE_EXCEDIDO 429,
 * INTEGRACAO 502, INDISPONIVEL 503.
 */
export type TipoErro =
  | 'VALIDACAO'
  | 'NAO_AUTENTICADO'
  | 'PROIBIDO'
  | 'NAO_ENCONTRADO'
  | 'CONFLITO'
  | 'REGRA_NEGOCIO'
  | 'LIMITE_EXCEDIDO'
  | 'INTEGRACAO'
  | 'INDISPONIVEL';

export interface DadosErroDominio {
  /** Código estável em UPPER_SNAKE com prefixo do módulo. Contrato público: nunca renomeie. */
  codigo: string;
  tipo: TipoErro;
  /** Mensagem amigável em português, com acentuação, dizendo o que fazer. */
  mensagemUsuario: string;
  /** Detalhes só para o log. Nunca coloque segredo, CPF, CNPJ ou código recebido. */
  contexto?: Record<string, unknown>;
  /**
   * Membros de extensão públicos do Problem Details (RFC 9457), copiados para a raiz da
   * resposta (ex.: `faltaCentavos`). Só números e textos não sensíveis (ADR-011 da spec 004).
   */
  extensoes?: Readonly<Record<string, number | string>>;
  /**
   * Campos pendentes ou inválidos, publicados como `erros` no Problem Details (ex.:
   * `LANDING_INCOMPLETA` da spec 008, 422 com a lista do que falta).
   */
  erros?: readonly CampoInvalido[];
}

/** Erro de negócio tipado, sem dependência de HTTP (skill logs-erros). */
export class ErroDominio extends Error {
  override readonly name = 'ErroDominio';
  readonly codigo: string;
  readonly tipo: TipoErro;
  readonly mensagemUsuario: string;
  readonly contexto: Record<string, unknown>;
  readonly extensoes: Readonly<Record<string, number | string>>;
  readonly erros: readonly CampoInvalido[] | undefined;

  constructor(dados: DadosErroDominio) {
    super(dados.codigo);
    this.codigo = dados.codigo;
    this.tipo = dados.tipo;
    this.mensagemUsuario = dados.mensagemUsuario;
    this.contexto = dados.contexto ?? {};
    this.extensoes = dados.extensoes ?? {};
    this.erros = dados.erros;
  }
}

/** Campo inválido numa entrada (DP-23). */
export interface CampoInvalido {
  campo: string;
  mensagem: string;
}

/** Erro de validação de entrada com a lista de campos (HTTP 400). */
export class ErroValidacao extends ErroDominio {
  override readonly erros: readonly CampoInvalido[];

  constructor(erros: readonly CampoInvalido[]) {
    super({
      codigo: 'VALIDACAO_ENTRADA_INVALIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Alguns campos estão inválidos. Corrija os campos indicados e tente de novo.',
      contexto: { campos: erros.map((erro) => erro.campo) },
    });
    this.erros = erros;
  }
}
