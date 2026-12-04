import { Inject, Injectable } from '@nestjs/common';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { ReferenciaLancamento } from '../../dominio/referencia-lancamento';
import { MovimentacaoCarteira, type SaidaMovimento } from './movimentacao-carteira';

export interface EntradaEstornarCaptura {
  organizacaoId: string;
  /** Referência do valor capturado (ex.: o pedido). */
  referencia: ReferenciaLancamento;
  /** Padrão: o valor capturado inteiro. */
  valor?: Dinheiro;
  motivo: string;
  autorUsuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF10 (ADR-006): estorno de um valor capturado, até o capturado e uma vez por referência,
 * com auditoria `carteira.estorno`. Exportado para a 006 e a 010.
 */
@Injectable()
export class EstornarCapturaCasoDeUso {
  constructor(
    private readonly movimentacao: MovimentacaoCarteira,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
  ) {}

  async executar(entrada: EntradaEstornarCaptura): Promise<SaidaMovimento> {
    const autor = { tipo: 'USUARIO' as const, id: entrada.autorUsuarioId };
    return this.movimentacao.movimentar(
      { organizacaoId: entrada.organizacaoId, referencia: entrada.referencia, autor },
      (carteira, daReferencia, contexto) =>
        carteira.estornar(
          {
            referencia: entrada.referencia,
            motivo: entrada.motivo,
            ...(entrada.valor === undefined ? {} : { valor: entrada.valor }),
          },
          daReferencia,
          contexto,
        ),
      async (novos) => {
        for (const lancamento of novos) {
          const props = lancamento.paraProps();
          await this.auditoria.registrar({
            acao: 'carteira.estorno',
            atorTipo: 'USUARIO',
            atorId: entrada.autorUsuarioId,
            organizacaoId: entrada.organizacaoId,
            recursoTipo: 'lancamento',
            recursoId: lancamento.id,
            ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
            ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
            dados: {
              valorCentavos: props.valor.centavos.toString(),
              motivo: props.motivo,
              referenciaTipo: props.referencia.tipo,
              referenciaId: props.referencia.id,
            },
          });
        }
      },
    );
  }
}
