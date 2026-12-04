export const USUARIOS_PORTA = Symbol('USUARIOS_PORTA');

export interface UsuarioDaEquipe {
  id: string;
  nome: string;
  email: string;
  status: 'ATIVO' | 'BLOQUEADO';
}

/** Dados de usuários, pelo módulo identidade (spec 002). */
export interface UsuariosPorta {
  buscarPorIds(ids: readonly string[]): Promise<UsuarioDaEquipe[]>;
  buscarPorEmail(email: string): Promise<UsuarioDaEquipe | null>;
}
