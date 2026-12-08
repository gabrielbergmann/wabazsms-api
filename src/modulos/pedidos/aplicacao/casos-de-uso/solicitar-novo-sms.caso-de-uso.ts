import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { PedidosErros } from '../../dominio/pedidos.erros';
import { OPCOES_PEDIDOS, type OpcoesPedidos } from '../opcoes-pedidos';
import { NUMEROS_PORTA, type NumerosPorta } from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { buscarPedidoDaOrganizacao } from './buscar-pedido-da-organizacao';
import { MontadorPedidos, type PedidoDetalhe } from './pedido-visao';
import { RegistrosPedido } from './registros-pedido';

/**
 * Fluxo 6 da spec 006 (RF21; DP-03): novo SMS grátis no mesmo número, com o código recebido,
 * a janela aberta, fornecedor que suporta e sem outro pedido nos últimos 60 s. Não gera
 * lançamento na carteira.
 */
@Injectable()
export class SolicitarNovoSmsCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PEDIDOS) private readonly opcoes: OpcoesPedidos,
    private readonly registros: RegistrosPedido,
    private readonly montador: MontadorPedidos,
  ) {}

  async executar(entrada: { organizacaoId: string; pedidoId: string }): Promise<PedidoDetalhe> {
    const intervalo = this.opcoes.novoSmsIntervaloSegundos;
    const pedido = await buscarPedidoDaOrganizacao(
      this.pedidos,
      entrada.organizacaoId,
      entrada.pedidoId,
    );
    pedido.garantirNovoSms(this.relogio.agora(), intervalo);
    const tentativaId = pedido.tentativaAtualId;
    if (tentativaId === null) throw PedidosErros.novoSmsIndisponivel('SEM_TENTATIVA');
    await this.numeros.pedirNovoSms(tentativaId);

    const atualizado = await this.transacao.emTransacao(async () => {
      const bloqueado = await this.pedidos.bloquearPorId(pedido.id);
      if (bloqueado === null) throw PedidosErros.naoEncontrado(pedido.id);
      bloqueado.registrarNovoSms(this.relogio.agora(), intervalo);
      await this.registros.gravar(bloqueado);
      return bloqueado;
    });
    return this.montador.detalhe(atualizado);
  }
}
