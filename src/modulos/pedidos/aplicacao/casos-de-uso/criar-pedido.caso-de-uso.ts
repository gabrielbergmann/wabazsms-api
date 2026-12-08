import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ErroValidacao } from '../../../../compartilhado/dominio/erro-dominio';
import { NOME_NIVEL, type NivelPedido } from '../../dominio/nivel';
import { Pedido } from '../../dominio/pedido.entidade';
import { PedidosErros } from '../../dominio/pedidos.erros';
import type { AtivacaoWabaPedido } from '../../dominio/pedidos.eventos';
import { OPCOES_PEDIDOS, type OpcoesPedidos } from '../opcoes-pedidos';
import { AGENDADOR_PEDIDOS, type AgendadorPedidosPorta } from '../portas/agendador-pedidos.porta';
import { ATIVACAO_WABA_PORTA, type AtivacaoWabaPorta } from '../portas/ativacao-waba.porta';
import {
  type AutorMovimento,
  CARTEIRA_PEDIDOS,
  type CarteiraPedidosPorta,
} from '../portas/carteira.porta';
import { NUMEROS_PORTA, type NumerosPorta } from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import {
  PRECO_NIVEL_REPOSITORIO,
  type PrecoNivelRepositorio,
} from '../portas/preco-nivel.repositorio';
import { AplicarNumeroPedido } from './aplicar-numero-pedido';
import { MontadorPedidos, type PedidoDetalhe } from './pedido-visao';
import { RegistrosPedido } from './registros-pedido';

export interface EntradaCriarPedido {
  organizacaoId: string;
  usuarioId: string;
  /** Pedido pela API pública (009); `null` no app. */
  chaveApiId: string | null;
  nivel: NivelPedido;
  aceiteVendaConcluida: boolean;
  ativacaoWaba: AtivacaoWabaPedido | null;
  ip?: string;
  rastreio?: string;
}

/**
 * Fluxo 1 da spec 006 (RF03 a RF09, RF27; ADR-001 a ADR-003): preço e disponibilidade antes;
 * transação 1 com reserva (bloqueia a carteira e serializa a organização), limite de pedidos
 * em andamento, pedido `CRIADO`, ativação na WABA e auditoria; compra do número fora de
 * transação, no orçamento de 10 s; transação 2 com o número ou o cancelamento e a liberação.
 */
@Injectable()
export class CriarPedidoCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(PRECO_NIVEL_REPOSITORIO) private readonly precos: PrecoNivelRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(CARTEIRA_PEDIDOS) private readonly carteira: CarteiraPedidosPorta,
    @Inject(ATIVACAO_WABA_PORTA) private readonly ativacaoWaba: AtivacaoWabaPorta,
    @Inject(AGENDADOR_PEDIDOS) private readonly agendador: AgendadorPedidosPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PEDIDOS) private readonly opcoes: OpcoesPedidos,
    private readonly registros: RegistrosPedido,
    private readonly aplicarNumero: AplicarNumeroPedido,
    private readonly montador: MontadorPedidos,
  ) {}

  async executar(entrada: EntradaCriarPedido): Promise<PedidoDetalhe> {
    if (!entrada.aceiteVendaConcluida) {
      throw new ErroValidacao([
        {
          campo: 'aceiteVendaConcluida',
          mensagem: 'Aceite a regra de venda concluída para comprar o número.',
        },
      ]);
    }
    const preco = (await this.precos.buscar(entrada.nivel))?.preco ?? null;
    if (preco === null) throw PedidosErros.nivelIndisponivel(entrada.nivel);
    const disponivel = await this.numeros.disponibilidade({ [entrada.nivel]: preco.centavos });
    if (!disponivel[entrada.nivel]) throw PedidosErros.semNumeroDisponivel(entrada.nivel);

    const pedido = Pedido.criar({
      id: this.geradorId.gerar(),
      organizacaoId: entrada.organizacaoId,
      usuarioId: entrada.usuarioId,
      chaveApiId: entrada.chaveApiId,
      nivel: entrada.nivel,
      preco,
      tentativasMaximas: this.opcoes.tentativasPorNivel[entrada.nivel],
      janelaSegundos: this.opcoes.janelaSegundos,
      ativacaoWaba: entrada.ativacaoWaba,
      agora: this.relogio.agora(),
    });
    await this.transacao.emTransacao(() => this.reservarEGravar(pedido, entrada));

    const numero = await this.numeros.solicitar({
      pedidoId: pedido.id,
      organizacaoId: pedido.organizacaoId,
      nivel: pedido.nivel,
      ordemTentativa: 1,
      precoVendaCentavos: preco.centavos,
      prazoOrcamentoEm: new Date(pedido.criadoEm.getTime() + this.opcoes.orcamentoObterNumeroMs),
    });
    const final = await this.aplicarNumero.aplicar(pedido.id, 0, numero);
    return this.montador.detalhe(final);
  }

  private async reservarEGravar(pedido: Pedido, entrada: EntradaCriarPedido): Promise<void> {
    const autor: AutorMovimento =
      entrada.chaveApiId === null
        ? { tipo: 'USUARIO', id: entrada.usuarioId }
        : { tipo: 'CHAVE_API', id: entrada.chaveApiId };
    await this.carteira.reservar({
      organizacaoId: pedido.organizacaoId,
      pedidoId: pedido.id,
      valor: pedido.preco,
      descricao: `Pedido ${NOME_NIVEL[pedido.nivel]}: valor reservado`,
      autor,
    });
    const emAndamento = await this.pedidos.contarEmAndamento(pedido.organizacaoId);
    if (emAndamento >= this.opcoes.limiteEmAndamento) {
      throw PedidosErros.limiteEmAndamento(this.opcoes.limiteEmAndamento);
    }
    await this.registros.gravar(pedido, true);
    const ativacao = pedido.ativacaoWaba;
    if (ativacao !== null) {
      await this.ativacaoWaba.preparar({
        organizacaoId: pedido.organizacaoId,
        pedidoId: pedido.id,
        usuarioId: pedido.usuarioId,
        wabaId: ativacao.wabaId,
        nomeExibicao: ativacao.nomeExibicao,
      });
    }
    await this.auditoria.registrar({
      acao: 'pedido.criado',
      atorTipo: autor.tipo,
      atorId: autor.id,
      organizacaoId: pedido.organizacaoId,
      recursoTipo: 'pedido',
      recursoId: pedido.id,
      ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
      ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
      dados: {
        nivel: pedido.nivel,
        precoCentavos: pedido.preco.centavos.toString(),
        origem: pedido.origem,
        ativacaoWaba: ativacao !== null,
      },
    });
    this.transacao.aposConfirmar(() =>
      this.agendador.agendarExpiracao(pedido.id, pedido.janelaExpiraEm),
    );
  }
}
