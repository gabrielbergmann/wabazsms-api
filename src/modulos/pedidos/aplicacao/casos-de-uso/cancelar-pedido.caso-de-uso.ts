import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { NOME_NIVEL } from '../../dominio/nivel';
import { PedidosErros } from '../../dominio/pedidos.erros';
import {
  type AutorMovimento,
  CARTEIRA_PEDIDOS,
  type CarteiraPedidosPorta,
} from '../portas/carteira.porta';
import { NUMEROS_PORTA, type NumerosPorta } from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { buscarPedidoDaOrganizacao } from './buscar-pedido-da-organizacao';
import { MontadorPedidos, type PedidoDetalhe } from './pedido-visao';
import { RegistrarCodigoPedidoCasoDeUso } from './registrar-codigo-pedido.caso-de-uso';
import { RegistrosPedido } from './registros-pedido';

export interface EntradaCancelarPedido {
  organizacaoId: string;
  pedidoId: string;
  usuarioId: string;
  chaveApiId: string | null;
  ip?: string;
  rastreio?: string;
}

/**
 * Fluxo 5 da spec 006 (RF19, RF20; ADR-005): confere status e tempo mínimo, cancela no
 * fornecedor fora de transação (`CANCELAMENTO_PENDENTE` segue; código já recebido vira venda
 * e 409) e, com o pedido bloqueado e ainda aguardando, cancela, libera e audita.
 */
@Injectable()
export class CancelarPedidoCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(CARTEIRA_PEDIDOS) private readonly carteira: CarteiraPedidosPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly registros: RegistrosPedido,
    private readonly registrarCodigo: RegistrarCodigoPedidoCasoDeUso,
    private readonly montador: MontadorPedidos,
  ) {}

  async executar(entrada: EntradaCancelarPedido): Promise<PedidoDetalhe> {
    const pedido = await buscarPedidoDaOrganizacao(
      this.pedidos,
      entrada.organizacaoId,
      entrada.pedidoId,
    );
    pedido.garantirCancelavelPeloCliente(this.relogio.agora());
    const tentativaId = pedido.tentativaAtualId;
    if (tentativaId === null) throw PedidosErros.cancelamentoNaoPermitido(pedido.status);

    const resultado = await this.numeros.cancelar(tentativaId, 'CLIENTE');
    if (resultado === 'CODIGO_JA_RECEBIDO') {
      await this.registrarCodigo.executar({ pedidoId: pedido.id, tentativaId });
      throw PedidosErros.codigoJaRecebido();
    }

    const autor: AutorMovimento =
      entrada.chaveApiId === null
        ? { tipo: 'USUARIO', id: entrada.usuarioId }
        : { tipo: 'CHAVE_API', id: entrada.chaveApiId };
    const cancelado = await this.transacao.emTransacao(async () => {
      const bloqueado = await this.pedidos.bloquearPorId(pedido.id);
      if (bloqueado === null) throw PedidosErros.naoEncontrado(pedido.id);
      if (bloqueado.temCaptura) throw PedidosErros.codigoJaRecebido();
      if (
        bloqueado.tentativaAtualId !== tentativaId ||
        !bloqueado.cancelar('CLIENTE', this.relogio.agora())
      ) {
        throw PedidosErros.cancelamentoNaoPermitido(bloqueado.status);
      }
      await this.carteira.liberar({
        organizacaoId: bloqueado.organizacaoId,
        pedidoId: bloqueado.id,
        descricao: `Pedido ${NOME_NIVEL[bloqueado.nivel]} cancelado: valor liberado`,
        autor,
      });
      await this.auditoria.registrar({
        acao: 'pedido.cancelado',
        atorTipo: autor.tipo,
        atorId: autor.id,
        organizacaoId: bloqueado.organizacaoId,
        recursoTipo: 'pedido',
        recursoId: bloqueado.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: {
          nivel: bloqueado.nivel,
          precoCentavos: bloqueado.preco.centavos.toString(),
          cancelamentoNoFornecedor: resultado,
        },
      });
      await this.registros.gravar(bloqueado);
      return bloqueado;
    });
    return this.montador.detalhe(cancelado);
  }
}
