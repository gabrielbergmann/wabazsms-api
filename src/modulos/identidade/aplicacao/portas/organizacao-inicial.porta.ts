export const ORGANIZACAO_INICIAL = Symbol('ORGANIZACAO_INICIAL');

export interface DadosOrganizacaoInicial {
  usuarioId: string;
  nome: string;
  documentoTipo: 'CPF' | 'CNPJ';
  documentoNumero: string;
  email: string;
}

/** Cria a organização inicial com o usuário como Admin (RF-ORG-01), na transação corrente. */
export interface OrganizacaoInicialPorta {
  criar(dados: DadosOrganizacaoInicial): Promise<{ organizacaoId: string }>;
}
