import { Injectable } from '@nestjs/common';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { CancelarPedidoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/cancelar-pedido.caso-de-uso';
import { ConsultarPedidoInternoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/consultar-pedido-interno.caso-de-uso';
import { ConsultarPrecosCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/consultar-precos.caso-de-uso';
import { CriarPedidoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { ListarPedidosCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/listar-pedidos.caso-de-uso';
import { ObterPedidoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/obter-pedido.caso-de-uso';
import type {
  PedidoDetalhe,
  PedidoResumo,
} from '../../../pedidos/aplicacao/casos-de-uso/pedido-visao';
import { SolicitarNovoSmsCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/solicitar-novo-sms.caso-de-uso';
import type {
  AutorChaveApi,
  FiltroPedidosPublicos,
  NivelPedidoPublico,
  PaginaPedidosPublicos,
  PedidoPublico,
  PedidoResumoPublico,
  PrecoPublico,
} from '../../aplicacao/contratos-publicos';
import type { PedidosIntegracoesPorta } from '../../aplicacao/portas/pedidos-integracoes.porta';
import type { PedidoEventoWebhook } from '../../dominio/corpo-evento-webhook';

const iso = (data: Date | null): string | null => data?.toISOString() ?? null;

/** Mesma representação de `paraPedidoResumo` da 006 (conferida em `integracoes.contratos.spec.ts`). */
export function paraPedidoResumoPublico(resumo: PedidoResumo): PedidoResumoPublico {
  const dados = resumo.dados;
  return {
    id: dados.id,
    nivel: dados.nivel,
    status: dados.status,
    precoCentavos: dados.preco.centavosComoNumero(),
    numeroTelefone: dados.numeroTelefone,
    codigoRecebido: dados.codigoRecebido,
    criadoPor: resumo.criadoPor,
    origem: resumo.origem,
    criadoEm: dados.criadoEm.toISOString(),
    finalizadoEm: iso(dados.finalizadoEm),
  };
}

/** Mesma representação de `paraPedidoDetalhe` da 006 (conferida em `integracoes.contratos.spec.ts`). */
export function paraPedidoPublico(detalhe: PedidoDetalhe): PedidoPublico {
  const dados = detalhe.dados;
  return {
    id: dados.id,
    nivel: dados.nivel,
    status: dados.status,
    motivoCancelamento: dados.motivoCancelamento,
    precoCentavos: dados.preco.centavosComoNumero(),
    numeroTelefone: dados.numeroTelefone,
    codigoRecebido: dados.codigoRecebido,
    codigoRecebidoEm: iso(dados.codigoRecebidoEm),
    codigoApagado: dados.codigoApagadoEm !== null,
    janelaExpiraEm: dados.janelaExpiraEm.toISOString(),
    tentativaPrazoEm: iso(dados.tentativaPrazoEm),
    cancelavelApos: iso(dados.cancelavelApos),
    podeCancelar: detalhe.podeCancelar,
    podeSolicitarNovoSms: detalhe.podeSolicitarNovoSms,
    tentativaAtual: dados.tentativaAtualOrdem,
    tentativasMaximas: dados.tentativasMaximas,
    criadoPor: detalhe.criadoPor,
    origem: detalhe.origem,
    ativacaoWaba: dados.ativacaoWaba,
    estorno:
      dados.estorno === null || dados.estornadoEm === null
        ? null
        : {
            valorCentavos: dados.estorno.centavosComoNumero(),
            estornadoEm: dados.estornadoEm.toISOString(),
          },
    linhaDoTempo: detalhe.linhaDoTempo.map((etapa) => ({
      tipo: etapa.tipo,
      ocorridoEm: etapa.ocorridoEm.toISOString(),
      descricao: etapa.descricao,
    })),
    criadoEm: dados.criadoEm.toISOString(),
    atualizadoEm: dados.atualizadoEm.toISOString(),
    finalizadoEm: iso(dados.finalizadoEm),
  };
}

function rastreio(autor: AutorChaveApi): { ip?: string; rastreio?: string } {
  return {
    ...(autor.ip === undefined ? {} : { ip: autor.ip }),
    ...(autor.rastreio === undefined ? {} : { rastreio: autor.rastreio }),
  };
}

/**
 * Casos de uso de pedido da 006 para a API pública (RF13, RF14, RF16) e para o corpo dos
 * eventos de webhook (RF20, RF28). Pela chave, o aviso de venda concluída é aceito pelo
 * contrato da API (documentado no OpenAPI) e a ativação na WABA fica fora (spec 009, Fora do
 * escopo).
 */
@Injectable()
export class PedidosIntegracoesAdaptador implements PedidosIntegracoesPorta {
  constructor(
    private readonly consultarInterno: ConsultarPedidoInternoCasoDeUso,
    private readonly criarPedido: CriarPedidoCasoDeUso,
    private readonly obterPedido: ObterPedidoCasoDeUso,
    private readonly listarPedidos: ListarPedidosCasoDeUso,
    private readonly solicitarNovoSmsPedido: SolicitarNovoSmsCasoDeUso,
    private readonly cancelarPedido: CancelarPedidoCasoDeUso,
    private readonly consultarPrecos: ConsultarPrecosCasoDeUso,
  ) {}

  async paraEvento(pedidoId: string): Promise<PedidoEventoWebhook | null> {
    try {
      const pedido = await this.consultarInterno.executar({ pedidoId });
      return {
        id: pedido.id,
        nivel: pedido.nivel,
        status: pedido.status,
        numeroTelefone: pedido.numeroTelefone,
        codigoRecebido: pedido.codigoRecebido,
        precoCentavos: Number(pedido.precoCentavos),
        criadoEm: pedido.criadoEm,
        atualizadoEm: pedido.atualizadoEm,
      };
    } catch (erro) {
      if (erro instanceof ErroDominio && erro.tipo === 'NAO_ENCONTRADO') return null;
      throw erro;
    }
  }

  async criar(autor: AutorChaveApi, nivel: NivelPedidoPublico): Promise<PedidoPublico> {
    const detalhe = await this.criarPedido.executar({
      organizacaoId: autor.organizacaoId,
      usuarioId: autor.usuarioId,
      chaveApiId: autor.chaveApiId,
      nivel,
      aceiteVendaConcluida: true,
      ativacaoWaba: null,
      ...rastreio(autor),
    });
    return paraPedidoPublico(detalhe);
  }

  async obter(organizacaoId: string, pedidoId: string): Promise<PedidoPublico> {
    return paraPedidoPublico(await this.obterPedido.executar({ organizacaoId, pedidoId }));
  }

  async listar(
    organizacaoId: string,
    filtro: FiltroPedidosPublicos,
  ): Promise<PaginaPedidosPublicos> {
    const pagina = await this.listarPedidos.executar({ organizacaoId, ...filtro });
    return { ...pagina, itens: pagina.itens.map(paraPedidoResumoPublico) };
  }

  async solicitarNovoSms(organizacaoId: string, pedidoId: string): Promise<PedidoPublico> {
    return paraPedidoPublico(
      await this.solicitarNovoSmsPedido.executar({ organizacaoId, pedidoId }),
    );
  }

  async cancelar(autor: AutorChaveApi, pedidoId: string): Promise<PedidoPublico> {
    const detalhe = await this.cancelarPedido.executar({
      organizacaoId: autor.organizacaoId,
      pedidoId,
      usuarioId: autor.usuarioId,
      chaveApiId: autor.chaveApiId,
      ...rastreio(autor),
    });
    return paraPedidoPublico(detalhe);
  }

  async precos(): Promise<PrecoPublico[]> {
    const precos = await this.consultarPrecos.executar();
    return precos.itens.map(({ nivel, precoCentavos, disponivel }) => ({
      nivel,
      precoCentavos,
      disponivel,
    }));
  }
}
