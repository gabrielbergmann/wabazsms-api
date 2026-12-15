export const ORGANIZACOES_EXTENSAO = Symbol('ORGANIZACOES_EXTENSAO');

/** Acesso e nome da organização pelo módulo organizacoes (spec 003). */
export interface OrganizacoesExtensaoPorta {
  /** `pedidos:ler` utilizável agora: membro ativo numa organização ativa (RF05). */
  podeLerPedidos(entrada: {
    usuarioId: string;
    organizacaoId: string;
    doisFatoresAtivo: boolean;
    segundoFatorVerificado: boolean;
  }): Promise<boolean>;
  nome(organizacaoId: string): Promise<string>;
}
