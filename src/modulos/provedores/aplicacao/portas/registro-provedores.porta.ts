import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import type { Provedor } from '../../dominio/provedor.entidade';
import type { CapacidadesProvedor, ProvedorNumerosPorta } from './provedor-numeros.porta';

export const REGISTRO_PROVEDORES = Symbol('REGISTRO_PROVEDORES');

/**
 * Monta o adaptador de um provedor a partir da linha de `provedores` (credencial decifrada e
 * configuração validada), reaproveitando-o enquanto a configuração não mudar.
 */
export interface RegistroProvedoresPorta {
  /** O código pode rodar neste ambiente (`SIMULADO` nunca em produção, RF04). */
  disponivelNoAmbiente(codigo: CodigoProvedor): boolean;
  adaptadorPara(provedor: Provedor): ProvedorNumerosPorta;
  /** Capacidades pela configuração, sem montar o adaptador (vale para provedor sem linha). */
  capacidadesDe(codigo: CodigoProvedor, configuracao: Record<string, unknown>): CapacidadesProvedor;
}
