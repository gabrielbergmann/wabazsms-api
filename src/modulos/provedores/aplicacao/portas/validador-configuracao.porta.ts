import type { CodigoProvedor } from '../../dominio/codigo-provedor';

export const VALIDADOR_CONFIGURACAO = Symbol('VALIDADOR_CONFIGURACAO');

/** Esquema de `configuracao` de cada protocolo (RF25). */
export interface ValidadorConfiguracaoPorta {
  /**
   * Junta a configuração atual com as mudanças, aplica os padrões do protocolo e valida.
   * Inválida lança `PROVEDORES_CONFIGURACAO_INVALIDA` com os nomes dos campos.
   */
  normalizar(
    codigo: CodigoProvedor,
    atual: Record<string, unknown>,
    mudancas: Record<string, unknown>,
  ): Record<string, unknown>;
  /** Tem tudo o que o protocolo exige para ativar (ex.: OnlineSim `servico` e `pais`). */
  completaParaAtivar(codigo: CodigoProvedor, configuracao: Record<string, unknown>): boolean;
}
