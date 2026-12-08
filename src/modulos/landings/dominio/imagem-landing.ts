export const USOS_IMAGEM_LANDING = ['LOGO', 'GALERIA'] as const;

export type UsoImagemLanding = (typeof USOS_IMAGEM_LANDING)[number];

/** Imagem já validada e regravada em WebP sem metadados (RF09), guardada no S3. */
export interface ImagemLanding {
  id: string;
  organizacaoId: string;
  landingId: string;
  uso: UsoImagemLanding;
  /** Sempre gerada pela API (`chaveObjetoImagem`), nunca o nome do arquivo enviado. */
  chaveObjeto: string;
  largura: number;
  altura: number;
  tamanhoBytes: number;
  criadoEm: Date;
}

/** `landings/<landingId>/<imagemId>.webp` (spec 008, Modelo de dados). */
export function chaveObjetoImagem(landingId: string, imagemId: string): string {
  return `landings/${landingId}/${imagemId}.webp`;
}
