export const ORGANIZACAO_SITUACAO = Symbol('ORGANIZACAO_SITUACAO');

/** Situação da organização (003/010): landing de organização bloqueada não é servida (RF28). */
export interface OrganizacaoSituacaoPorta {
  estaBloqueada(organizacaoId: string): Promise<boolean>;
}
