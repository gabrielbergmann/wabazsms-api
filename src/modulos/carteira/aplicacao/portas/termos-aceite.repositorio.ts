import type { AceiteTermos } from '../../dominio/termos';

export const TERMOS_ACEITE_REPOSITORIO = Symbol('TERMOS_ACEITE_REPOSITORIO');

export interface TermosAceiteRepositorio {
  /** Grava o aceite; `false` se o usuário já tinha aceitado esta versão (único por usuário e versão). */
  registrar(aceite: AceiteTermos): Promise<boolean>;
  aceitou(usuarioId: string, versao: string): Promise<boolean>;
}
