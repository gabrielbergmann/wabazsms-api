import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ConsultarEstornoPedidoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/consultar-estorno-pedido.caso-de-uso';
import { ContarPedidosEmAndamentoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/contar-pedidos-em-andamento.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import { EstornarPedidoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/estornar-pedido.caso-de-uso';
import { ListarPedidosPlataformaCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/listar-pedidos-plataforma.caso-de-uso';
import { ListarPrecosNiveisCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/listar-precos-niveis.caso-de-uso';
import { ObterPedidoPlataformaCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/obter-pedido-plataforma.caso-de-uso';
import type { PedidoResumo } from '../../../pedidos/aplicacao/casos-de-uso/pedido-visao';
import { ResumirPedidosPeriodoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/resumir-pedidos-periodo.caso-de-uso';
import type { AtorPlataforma } from '../../aplicacao/ator-plataforma';
import type { NivelPedidoPlataforma, Pagina } from '../../aplicacao/contratos-plataforma';
import type {
  ContagemPedidosPeriodo,
  EstornoRealizado,
  FiltroPedidosPlataforma,
  PedidoPlataforma,
  PedidoPlataformaDetalhe,
  PedidosPlataformaPorta,
  PrecoNivelPlataforma,
  SituacaoEstornoPlataforma,
} from '../../aplicacao/portas/pedidos-plataforma.porta';
import type { Periodo } from '../../dominio/periodo';
import { aoRecusar } from './erros-donos';

const PEDIDO_NAO_ENCONTRADO = ['PEDIDO_NAO_ENCONTRADO'];

/** Pedido da 006 sem o código recebido (RNF04). */
export function pedidoPlataforma(resumo: PedidoResumo): PedidoPlataforma {
  const dados = resumo.dados;
  return {
    id: dados.id,
    organizacaoId: dados.organizacaoId,
    criadoPor: resumo.criadoPor,
    origem: resumo.origem,
    nivel: dados.nivel,
    status: dados.status,
    motivoCancelamento: dados.motivoCancelamento,
    preco: dados.preco,
    capturado: resumo.valorCapturado,
    estornado: dados.estorno ?? Dinheiro.zero(),
    estornadoEm: dados.estornadoEm,
    numeroTelefone: dados.numeroTelefone,
    tentativaAtual: dados.tentativaAtualOrdem,
    tentativasMaximas: dados.tentativasMaximas,
    janelaExpiraEm: dados.janelaExpiraEm,
    codigoRecebidoEm: dados.codigoRecebidoEm,
    criadoEm: dados.criadoEm,
    finalizadoEm: dados.finalizadoEm,
    atualizadoEm: dados.atualizadoEm,
  };
}

/** Pedidos, estorno e preços por nível pelos casos de uso exportados da 006. */
@Injectable()
export class PedidosPlataformaAdaptador implements PedidosPlataformaPorta {
  constructor(
    private readonly listarPedidos: ListarPedidosPlataformaCasoDeUso,
    private readonly obterPedido: ObterPedidoPlataformaCasoDeUso,
    private readonly consultarEstorno: ConsultarEstornoPedidoCasoDeUso,
    private readonly estornarPedido: EstornarPedidoCasoDeUso,
    private readonly resumirPedidos: ResumirPedidosPeriodoCasoDeUso,
    private readonly contarEmAndamentoPedidos: ContarPedidosEmAndamentoCasoDeUso,
    private readonly listarPrecos: ListarPrecosNiveisCasoDeUso,
    private readonly definirPreco: DefinirPrecoNivelCasoDeUso,
  ) {}

  async listar(filtro: FiltroPedidosPlataforma): Promise<Pagina<PedidoPlataforma>> {
    const pagina = await this.listarPedidos.executar(filtro);
    return { ...pagina, itens: pagina.itens.map(pedidoPlataforma) };
  }

  async obter(pedidoId: string): Promise<PedidoPlataformaDetalhe | null> {
    const detalhe = await aoRecusar(
      this.obterPedido.executar({ pedidoId }),
      PEDIDO_NAO_ENCONTRADO,
      null,
    );
    if (detalhe === null) return null;
    return { ...pedidoPlataforma(detalhe), linhaDoTempo: detalhe.linhaDoTempo };
  }

  async situacaoEstorno(pedidoId: string): Promise<SituacaoEstornoPlataforma | null> {
    const situacao = await this.consultarEstorno.executar({ pedidoId });
    if (situacao === null) return null;
    return {
      organizacaoId: situacao.organizacaoId,
      capturado: situacao.capturado,
      estornado: situacao.estornado,
      estornavel: situacao.estornavel,
    };
  }

  async estornar(entrada: {
    pedidoId: string;
    organizacaoId: string;
    valor: Dinheiro;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<EstornoRealizado> {
    const estornado = await this.estornarPedido.executar({
      pedidoId: entrada.pedidoId,
      organizacaoId: entrada.organizacaoId,
      motivo: entrada.motivo,
      valorCentavos: entrada.valor.centavosComoNumero(),
      autorUsuarioId: entrada.ator.usuarioId,
      ...(entrada.ator.ip === undefined ? {} : { ip: entrada.ator.ip }),
      ...(entrada.ator.rastreio === undefined ? {} : { rastreio: entrada.ator.rastreio }),
    });
    return {
      lancamentoId: estornado.estornoCarteira.lancamentoId,
      estornadoTotal: estornado.dados.estorno ?? entrada.valor,
      saldoDisponivel: estornado.estornoCarteira.saldoDisponivel,
    };
  }

  resumirPeriodo(periodo: Periodo): Promise<ContagemPedidosPeriodo> {
    return this.resumirPedidos.executar(periodo);
  }

  contarEmAndamento(organizacaoId: string): Promise<number> {
    return this.contarEmAndamentoPedidos.executar({ organizacaoId });
  }

  async precosNiveis(): Promise<PrecoNivelPlataforma[]> {
    return (await this.listarPrecos.executar()).map((preco) => ({ ...preco }));
  }

  async definirPrecoNivel(
    nivel: NivelPedidoPlataforma,
    preco: Dinheiro | null,
    ator: AtorPlataforma,
  ): Promise<PrecoNivelPlataforma> {
    const gravado = await this.definirPreco.executar({
      nivel,
      precoCentavos: preco === null ? null : preco.centavosComoNumero(),
      usuarioId: ator.usuarioId,
      ...(ator.ip === undefined ? {} : { ip: ator.ip }),
      ...(ator.rastreio === undefined ? {} : { rastreio: ator.rastreio }),
    });
    return { ...gravado };
  }
}
