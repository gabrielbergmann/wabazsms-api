import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { CalculadoraPrazos } from '../../dominio/calculadora-prazos';
import type { Pedido } from '../../dominio/pedido.entidade';
import { OPCOES_PEDIDOS, type OpcoesPedidos } from '../opcoes-pedidos';
import { AGENDADOR_PEDIDOS, type AgendadorPedidosPorta } from '../portas/agendador-pedidos.porta';
import { NUMEROS_PORTA, type NumerosPorta, type TentativaNumero } from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { AplicarNumeroPedido } from './aplicar-numero-pedido';
import { ExpirarPedidoCasoDeUso } from './expirar-pedido.caso-de-uso';
import { RegistrarCodigoPedidoCasoDeUso } from './registrar-codigo-pedido.caso-de-uso';
import { RegistrosPedido } from './registros-pedido';

/** De onde veio o fim da tentativa: job agendado, fornecedor (RF18) ou varredura (RF31). */
export type OrigemFimTentativa = 'JOB' | 'PROVEDOR' | 'VARREDURA';

export interface EntradaEncerrarTentativa {
  pedidoId: string;
  origem: OrigemFimTentativa;
  /** Do job: a ordem da tentativa agendada. */
  ordem?: number;
  /** Do fornecedor: a tentativa encerrada. */
  tentativaId?: string;
}

export type ResultadoFimTentativa =
  'IGNORADO' | 'CODIGO_RECEBIDO' | 'TROCADA' | 'CANCELADO' | 'ESTENDIDA' | 'EXPIRADO';

/**
 * Fluxo 3 da spec 006 (RF13 a RF18; ADR-004): no fim de uma tentativa sem código, troca de
 * fornecedor se há tentativa sobrando, candidato e ao menos 120 s de janela (cancela a atual
 * antes de comprar a nova); sem troca, mantém a tentativa até o limite dela; depois, expira.
 */
@Injectable()
export class EncerrarTentativaPedidoCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(AGENDADOR_PEDIDOS) private readonly agendador: AgendadorPedidosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PEDIDOS) private readonly opcoes: OpcoesPedidos,
    private readonly registros: RegistrosPedido,
    private readonly aplicarNumero: AplicarNumeroPedido,
    private readonly registrarCodigo: RegistrarCodigoPedidoCasoDeUso,
    private readonly expirar: ExpirarPedidoCasoDeUso,
  ) {}

  async executar(entrada: EntradaEncerrarTentativa): Promise<ResultadoFimTentativa> {
    const pedido = await this.pedidos.buscarPorId(entrada.pedidoId);
    const tentativaId = pedido?.tentativaAtualId ?? null;
    if (pedido === null || tentativaId === null || !this.ehDaTentativaAtual(pedido, entrada)) {
      return 'IGNORADO';
    }
    const agora = this.relogio.agora();
    const prazo = pedido.tentativaPrazoEm;
    // Job de um prazo que já foi estendido (RF15): o job do novo prazo cuida.
    if (entrada.origem === 'JOB' && prazo !== null && agora < prazo) return 'IGNORADO';

    const tentativa = await this.numeros.consultarTentativa(tentativaId);
    if (tentativa.codigo !== null) {
      await this.registrarCodigo.executar({ pedidoId: pedido.id, tentativaId });
      return 'CODIGO_RECEBIDO';
    }
    if (await this.trocaPossivel(pedido, agora)) return this.trocar(pedido, tentativaId, agora);

    const limite = this.limiteSemTroca(pedido, tentativa, agora);
    if (limite !== null) {
      await this.estender(pedido.id, tentativaId, limite);
      return 'ESTENDIDA';
    }
    const resultado = await this.expirar.executar({ pedidoId: pedido.id });
    return resultado === 'CODIGO_RECEBIDO' || resultado === 'CONCLUIDO'
      ? 'CODIGO_RECEBIDO'
      : resultado === 'EXPIRADO'
        ? 'EXPIRADO'
        : 'IGNORADO';
  }

  private ehDaTentativaAtual(pedido: Pedido, entrada: EntradaEncerrarTentativa): boolean {
    if (pedido.status !== 'AGUARDANDO_CODIGO') return false;
    if (entrada.ordem !== undefined && entrada.ordem !== pedido.tentativaAtualOrdem) return false;
    return entrada.tentativaId === undefined || entrada.tentativaId === pedido.tentativaAtualId;
  }

  private async trocaPossivel(pedido: Pedido, agora: Date): Promise<boolean> {
    if (!pedido.temTentativaSobrando) return false;
    if (pedido.janelaRestanteSegundos(agora) < this.opcoes.tempoMinimoTentativaSegundos) {
      return false;
    }
    const disponivel = await this.numeros.disponibilidade(
      { [pedido.nivel]: pedido.preco.centavos },
      pedido.id,
    );
    return disponivel[pedido.nivel];
  }

  private async trocar(
    pedido: Pedido,
    tentativaId: string,
    agora: Date,
  ): Promise<ResultadoFimTentativa> {
    const cancelamento = await this.numeros.cancelar(tentativaId, 'TROCA');
    if (cancelamento === 'CODIGO_JA_RECEBIDO') {
      await this.registrarCodigo.executar({ pedidoId: pedido.id, tentativaId });
      return 'CODIGO_RECEBIDO';
    }
    const numero = await this.numeros.solicitar({
      pedidoId: pedido.id,
      organizacaoId: pedido.organizacaoId,
      nivel: pedido.nivel,
      ordemTentativa: pedido.tentativaAtualOrdem + 1,
      precoVendaCentavos: pedido.preco.centavos,
      prazoOrcamentoEm: new Date(agora.getTime() + this.opcoes.orcamentoObterNumeroMs),
    });
    const final = await this.aplicarNumero.aplicar(pedido.id, pedido.tentativaAtualOrdem, numero);
    return final.status === 'CANCELADO' ? 'CANCELADO' : 'TROCADA';
  }

  /** RF15: a tentativa ainda vale no fornecedor e na janela; `null` = acabou. */
  private limiteSemTroca(pedido: Pedido, tentativa: TentativaNumero, agora: Date): Date | null {
    const prazoProvedor = tentativa.prazoMaximoProvedorEm;
    if (tentativa.status !== 'AGUARDANDO_CODIGO' || prazoProvedor === null) return null;
    const limite = CalculadoraPrazos.limiteDaTentativa(pedido.janelaExpiraEm, prazoProvedor);
    return limite > agora ? limite : null;
  }

  private async estender(pedidoId: string, tentativaId: string, limite: Date): Promise<void> {
    await this.transacao.emTransacao(async () => {
      const bloqueado = await this.pedidos.bloquearPorId(pedidoId);
      if (bloqueado?.tentativaAtualId !== tentativaId) return;
      if (bloqueado.estenderTentativa(limite, this.relogio.agora())) {
        await this.registros.gravar(bloqueado);
      }
      const ordem = bloqueado.tentativaAtualOrdem;
      this.transacao.aposConfirmar(() =>
        this.agendador.agendarFimTentativa(pedidoId, ordem, limite, true),
      );
    });
  }
}
