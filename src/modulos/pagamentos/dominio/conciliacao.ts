import type { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import type { StatusRecarga } from './recarga.entidade';
import type { SituacaoCobranca } from './situacao-cobranca';

export const MOTIVOS_ANALISE = [
  'VALOR_DIVERGENTE',
  'ESTORNADA_APOS_CONFIRMAR',
  'CONTESTADA_APOS_CONFIRMAR',
] as const;
export type MotivoAnalise = (typeof MOTIVOS_ANALISE)[number];

export type DecisaoConciliacao =
  | { acao: 'CREDITAR'; valorPago: Dinheiro }
  | { acao: 'ANALISE'; motivo: MotivoAnalise }
  | { acao: 'FALHAR' }
  | { acao: 'EXPIRAR' }
  | { acao: 'NADA' };

const NADA: DecisaoConciliacao = { acao: 'NADA' };

/**
 * Fluxo 4 da spec 004 (ADR-009): o que fazer com a recarga a partir da consulta ao gateway.
 * Paga com o valor certo credita mesmo `EXPIRADA` ou `FALHOU` (RF25: o dinheiro entrou);
 * valor divergente, devolução ou contestação de recarga confirmada vão para análise manual
 * (RF26); `EM_ANALISE` só sai pela mão do Super Admin.
 */
export function decidirConciliacao(
  status: StatusRecarga,
  valor: Dinheiro,
  situacao: SituacaoCobranca,
  valorPago: Dinheiro | null,
): DecisaoConciliacao {
  if (status === 'EM_ANALISE') return NADA;
  switch (situacao) {
    case 'PAGA':
      if (status === 'CONFIRMADA') return NADA;
      if (valorPago?.ehIgualA(valor) !== true) {
        return { acao: 'ANALISE', motivo: 'VALOR_DIVERGENTE' };
      }
      return { acao: 'CREDITAR', valorPago };
    case 'ESTORNADA':
    case 'CONTESTADA':
      if (status === 'CONFIRMADA') {
        return {
          acao: 'ANALISE',
          motivo:
            situacao === 'ESTORNADA' ? 'ESTORNADA_APOS_CONFIRMAR' : 'CONTESTADA_APOS_CONFIRMAR',
        };
      }
      return status === 'FALHOU' ? NADA : { acao: 'FALHAR' };
    case 'EXPIRADA':
    case 'CANCELADA':
      return status === 'PENDENTE' ? { acao: 'EXPIRAR' } : NADA;
    case 'FALHOU':
      return status === 'PENDENTE' ? { acao: 'FALHAR' } : NADA;
    case 'AGUARDANDO':
      return NADA;
  }
}
