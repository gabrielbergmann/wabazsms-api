import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { AutorLancamento } from '../../dominio/lancamento.entidade';
import { MovimentacaoCarteira, type SaidaMovimento } from './movimentacao-carteira';

export interface EntradaAjustarSaldo {
  organizacaoId: string;
  /** Com sinal, diferente de zero (ADR-005). */
  valor: Dinheiro;
  motivo: string;
  /** Super Admin (rota da 010) ou `SISTEMA` (seed local). */
  autor: AutorLancamento;
  /** Id do ajuste; padrão: um UUID v7 novo (cada chamada é um ajuste). Fixo = idempotente. */
  ajusteId?: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF11 (ADR-005): ajuste manual com motivo, sem deixar o disponível negativo, com auditoria
 * `carteira.ajuste_manual` (valor, motivo e autor). Exportado para a 010.
 */
@Injectable()
export class AjustarSaldoCasoDeUso {
  constructor(
    private readonly movimentacao: MovimentacaoCarteira,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
  ) {}

  async executar(entrada: EntradaAjustarSaldo): Promise<SaidaMovimento> {
    const referencia = { tipo: 'AJUSTE' as const, id: entrada.ajusteId ?? this.geradorId.gerar() };
    return this.movimentacao.movimentar(
      { organizacaoId: entrada.organizacaoId, referencia, autor: entrada.autor },
      (carteira, daReferencia, contexto) =>
        carteira.ajustar(
          { valor: entrada.valor, referencia, motivo: entrada.motivo },
          daReferencia,
          contexto,
        ),
      async (novos) => {
        for (const lancamento of novos) {
          const props = lancamento.paraProps();
          await this.auditoria.registrar({
            acao: 'carteira.ajuste_manual',
            atorTipo: entrada.autor.tipo,
            ...(entrada.autor.id === null ? {} : { atorId: entrada.autor.id }),
            organizacaoId: entrada.organizacaoId,
            recursoTipo: 'lancamento',
            recursoId: lancamento.id,
            ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
            ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
            dados: {
              valorCentavos: props.efeitoDisponivel.centavos.toString(),
              motivo: props.motivo,
            },
          });
        }
      },
    );
  }
}
