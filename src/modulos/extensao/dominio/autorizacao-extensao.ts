/** Validade do código de autorização (RF01 e ADR-001 da spec 012). */
export const VALIDADE_AUTORIZACAO_SEGUNDOS = 60;

/** O que o cliente autorizou no app, guardado até a extensão trocar o código pelo token. */
export interface AutorizacaoExtensao {
  extensaoId: string;
  /** Desafio PKCE `S256` enviado pela extensão. */
  desafio: string;
  usuarioId: string;
  /** Sessão do app que autorizou: se ela terminar antes da troca, a autorização não vale. */
  sessaoId: string;
  organizacaoId: string;
  doisFatoresAtivo: boolean;
  segundoFatorVerificado: boolean;
}

/**
 * Endereço que o navegador entrega só à extensão dona do id (ADR-002). É sempre montado aqui:
 * aceitar um endereço de quem chama seria um redirecionamento aberto.
 */
export function montarEnderecoRetorno(entrada: {
  extensaoId: string;
  codigo: string;
  estado: string;
}): string {
  const parametros = new URLSearchParams({ codigo: entrada.codigo, estado: entrada.estado });
  return `https://${entrada.extensaoId}.chromiumapp.org/conectar?${parametros.toString()}`;
}
