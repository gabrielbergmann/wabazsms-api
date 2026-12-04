/**
 * Quem executa uma ação de administração (rotas da spec 010). A permissão `plataforma:*` é
 * conferida pela 010/003 antes de chamar o caso de uso; aqui só registramos a autoria.
 */
export interface AtorPlataforma {
  usuarioId?: string;
  ip?: string;
  rastreio?: string;
}

/** Campos de autoria da auditoria a partir do ator (sem usuário = `SISTEMA`). */
export function dadosAtor(ator: AtorPlataforma): {
  atorTipo: 'USUARIO' | 'SISTEMA';
  atorId?: string;
  ip?: string;
  rastreio?: string;
} {
  return {
    atorTipo: ator.usuarioId === undefined ? 'SISTEMA' : 'USUARIO',
    ...(ator.usuarioId === undefined ? {} : { atorId: ator.usuarioId }),
    ...(ator.ip === undefined ? {} : { ip: ator.ip }),
    ...(ator.rastreio === undefined ? {} : { rastreio: ator.rastreio }),
  };
}
