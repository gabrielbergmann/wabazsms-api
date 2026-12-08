import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { CalculadoraPrazos } from '../../dominio/calculadora-prazos';
import { NOME_NIVEL } from '../../dominio/nivel';
import type { Pedido } from '../../dominio/pedido.entidade';
import { PedidosErros } from '../../dominio/pedidos.erros';
import { AGENDADOR_PEDIDOS, type AgendadorPedidosPorta } from '../portas/agendador-pedidos.porta';
import { CARTEIRA_PEDIDOS, type CarteiraPedidosPorta } from '../portas/carteira.porta';
import { NUMEROS_PORTA, type NumeroObtido, type NumerosPorta } from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { RegistrosPedido } from './registros-pedido';

/**
 * Resultado de uma compra de número no pedido (fluxo 1, passo 5; fluxo 3; varredura): com o
 * pedido bloqueado e ainda na tentativa esperada, grava o número e agenda o fim da tentativa
 * (RF09, RF13, RF14) ou, sem número, cancela com `SEM_NUMERO_DISPONIVEL` e libera a reserva
 * (RF08, RF15). Se o pedido mudou no meio, o número que sobrou é cancelado no fornecedor.
 */
@Injectable()
export class AplicarNumeroPedido {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(CARTEIRA_PEDIDOS) private readonly carteira: CarteiraPedidosPorta,
    @Inject(AGENDADOR_PEDIDOS) private readonly agendador: AgendadorPedidosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly registros: RegistrosPedido,
  ) {}

  /** `ordemAnterior`: 0 na primeira compra; a ordem atual na troca. */
  async aplicar(
    pedidoId: string,
    ordemAnterior: number,
    numero: NumeroObtido | null,
  ): Promise<Pedido> {
    const { pedido, sobrou } = await this.transacao.emTransacao(async () => {
      const bloqueado = await this.pedidos.bloquearPorId(pedidoId);
      if (bloqueado === null) throw PedidosErros.naoEncontrado(pedidoId);
      const esperado =
        bloqueado.tentativaAtualOrdem === ordemAnterior &&
        (ordemAnterior === 0
          ? bloqueado.status === 'CRIADO'
          : bloqueado.status === 'AGUARDANDO_CODIGO');
      if (!esperado) return { pedido: bloqueado, sobrou: numero };
      const agora = this.relogio.agora();
      if (numero === null) {
        bloqueado.cancelar('SEM_NUMERO_DISPONIVEL', agora);
        await this.carteira.liberar({
          organizacaoId: bloqueado.organizacaoId,
          pedidoId: bloqueado.id,
          descricao: `Pedido ${NOME_NIVEL[bloqueado.nivel]} sem número: valor liberado`,
          autor: { tipo: 'SISTEMA', id: null },
        });
      } else {
        const prazoTentativaEm = CalculadoraPrazos.prazoTentativa({
          criadoEm: bloqueado.criadoEm,
          janelaExpiraEm: bloqueado.janelaExpiraEm,
          tentativasMaximas: bloqueado.tentativasMaximas,
          ordem: numero.ordem,
          inicio: agora,
          prazoMaximoProvedorEm: numero.prazoMaximoProvedorEm,
        });
        bloqueado.registrarNumero(
          {
            tentativaId: numero.tentativaId,
            numeroTelefone: numero.numeroTelefone,
            ordem: numero.ordem,
            cancelavelApos: numero.cancelavelApos,
            prazoTentativaEm,
            suportaNovoSms: numero.suportaNovoSms,
          },
          agora,
        );
        this.transacao.aposConfirmar(() =>
          this.agendador.agendarFimTentativa(bloqueado.id, numero.ordem, prazoTentativaEm),
        );
      }
      await this.registros.gravar(bloqueado);
      return { pedido: bloqueado, sobrou: null };
    });
    if (sobrou !== null) await this.numeros.cancelar(sobrou.tentativaId, 'EXPIRACAO');
    return pedido;
  }
}
