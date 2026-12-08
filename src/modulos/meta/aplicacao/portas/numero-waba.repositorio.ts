import type { NumeroWaba } from '../../dominio/conta-meta';

export const NUMERO_WABA_REPOSITORIO = Symbol('NUMERO_WABA_REPOSITORIO');

export type DadosNumeroWaba = Omit<NumeroWaba, 'id' | 'organizacaoId' | 'wabaId' | 'waacId'>;

/** O que a sincronização lê da Meta; nome pedido, decisão e recusa só vêm pelo webhook. */
export type NumeroSincronizado = Omit<
  DadosNumeroWaba,
  'nomeSolicitado' | 'decisaoNome' | 'motivoRecusaNome'
>;

export interface NumeroWabaRepositorio {
  listarDaWaba(wabaId: string): Promise<NumeroWaba[]>;
  listarDasWabas(wabaIds: readonly string[]): Promise<NumeroWaba[]>;
  /**
   * Grava os números lidos da Meta (por `metaNumeroId`) e apaga os da WABA que não vieram
   * (RF09). `gerarId` dá o id dos números novos. Não mexe nos campos do webhook de nome.
   */
  substituirDaWaba(
    waba: { id: string; organizacaoId: string },
    numeros: readonly NumeroSincronizado[],
    gerarId: () => string,
  ): Promise<void>;
  atualizar(id: string, campos: Partial<DadosNumeroWaba>): Promise<void>;
  /** Números já na Meta em todas as WABAs da BM (teto de números, RF15). */
  contarDaBm(bmId: string): Promise<number>;
}
