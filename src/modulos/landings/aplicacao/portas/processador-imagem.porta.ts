export const PROCESSADOR_IMAGEM = Symbol('PROCESSADOR_IMAGEM');

/** Imagem validada e regravada em WebP sem metadados (RF09). */
export interface ImagemProcessada {
  conteudo: Buffer;
  largura: number;
  altura: number;
}

export interface ProcessadorImagemPorta {
  /**
   * Confere o tipo real pelos bytes (JPEG, PNG ou WebP), decodifica sem aviso, confere as
   * dimensões e regrava. Recusa com `LANDING_IMAGEM_TIPO_INVALIDO`, `_DIMENSOES_INVALIDAS`
   * ou `_CORROMPIDA`.
   */
  processar(conteudo: Buffer): Promise<ImagemProcessada>;
}
