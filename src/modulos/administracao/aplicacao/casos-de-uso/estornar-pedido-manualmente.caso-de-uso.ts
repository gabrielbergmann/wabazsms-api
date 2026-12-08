import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { estornoValidado } from '../../dominio/dinheiro-plataforma';
import { motivoValidado } from '../../dominio/motivo';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import { type AtorPlataforma, auditarPlataforma } from '../ator-plataforma';
import {
  type EstornoRealizado,
  PEDIDOS_PLATAFORMA,
  type PedidosPlataformaPorta,
} from '../portas/pedidos-plataforma.porta';

export interface EntradaEstornoManual {
  organizacaoId: string;
  pedidoId: string;
  valorCentavos: number;
  motivo: string;
  ator: AtorPlataforma;
}

/**
 * RF27 e RF28 (ADR-004, ADR-005): estorno manual, parcial ou total, limitado ao que ainda pode
 * ser estornado. Com a linha do pedido bloqueada, confere que o pedido é da organização do
 * caminho (senão 404), que há valor capturado e que o valor somado aos estornos anteriores não
 * passa do capturado (`PLATAFORMA_ESTORNO_INVALIDO` com o máximo); grava o `ESTORNO` pela 006/004
 * e audita `carteira.estorno_manual`, tudo na mesma transação.
 */
@Injectable()
export class EstornarPedidoManualmenteCasoDeUso {
  constructor(
    @Inject(PEDIDOS_PLATAFORMA) private readonly pedidos: PedidosPlataformaPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  executar(entrada: EntradaEstornoManual): Promise<EstornoRealizado> {
    const motivo = motivoValidado(entrada.motivo);
    return this.transacao.emTransacao(async () => {
      const situacao = await this.pedidos.situacaoEstorno(entrada.pedidoId);
      if (situacao?.organizacaoId !== entrada.organizacaoId) {
        throw PlataformaErros.pedidoNaoEncontrado();
      }
      const valor = estornoValidado(entrada.valorCentavos, situacao.estornavel);
      const estorno = await this.pedidos.estornar({
        pedidoId: entrada.pedidoId,
        organizacaoId: entrada.organizacaoId,
        valor,
        motivo,
        ator: entrada.ator,
      });
      await auditarPlataforma(this.auditoria, entrada.ator, {
        acao: 'carteira.estorno_manual',
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'pedido',
        recursoId: entrada.pedidoId,
        dados: {
          motivo,
          valorCentavos: valor.centavos.toString(),
          capturadoCentavos: situacao.capturado.centavos.toString(),
          estornadoAntesCentavos: situacao.estornado.centavos.toString(),
          estornadoDepoisCentavos: estorno.estornadoTotal.centavos.toString(),
          lancamentoId: estorno.lancamentoId,
        },
      });
      return estorno;
    });
  }
}
