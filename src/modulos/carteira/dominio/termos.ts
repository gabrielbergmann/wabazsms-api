import { CarteiraErros } from './carteira.erros';

/** Aceite dos Termos de Uso da carteira por usuário e versão (RF17, ADR-007 da spec 004). */
export interface AceiteTermos {
  id: string;
  usuarioId: string;
  organizacaoId: string;
  versao: string;
  ip: string | null;
  aceitoEm: Date;
}

/** Só a versão atual pode ser aceita (RF17). */
export function exigirVersaoAtual(versaoEnviada: string, versaoAtual: string): void {
  if (versaoEnviada !== versaoAtual) throw CarteiraErros.termosVersaoDesatualizada();
}
