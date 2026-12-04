/** Quem age na organização ativa (vem da sessão, nunca do corpo da requisição). */
export interface AtorOrganizacao {
  usuarioId: string;
  organizacaoId: string;
  ip?: string;
  rastreio?: string;
}

/** Campos de autoria da auditoria a partir do ator. */
export function autoria(ator: AtorOrganizacao): {
  atorTipo: 'USUARIO';
  atorId: string;
  organizacaoId: string;
  ip?: string;
  rastreio?: string;
} {
  return {
    atorTipo: 'USUARIO',
    atorId: ator.usuarioId,
    organizacaoId: ator.organizacaoId,
    ...(ator.ip === undefined ? {} : { ip: ator.ip }),
    ...(ator.rastreio === undefined ? {} : { rastreio: ator.rastreio }),
  };
}
