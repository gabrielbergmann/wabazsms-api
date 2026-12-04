export const OPCOES_ORGANIZACOES = Symbol('OPCOES_ORGANIZACOES');

/** Configuração do módulo (variáveis de ambiente da spec 003). */
export interface OpcoesOrganizacoes {
  appUrl: string;
  conviteValidadeSegundos: number;
  conviteReenvioIntervaloSegundos: number;
  convitesPendentesMaximo: number;
}
