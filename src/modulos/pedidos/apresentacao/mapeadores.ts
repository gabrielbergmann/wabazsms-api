import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type { EntradaListarPedidos } from '../aplicacao/casos-de-uso/consulta-pedidos';
import type { PedidoDetalhe, PedidoResumo } from '../aplicacao/casos-de-uso/pedido-visao';
import { PedidosErros } from '../dominio/pedidos.erros';
import type {
  ListarPedidosEntrada,
  PedidoDetalheResposta,
  PedidoResumoResposta,
} from './pedidos.esquemas';

/** Organização ativa da sessão (a guarda de permissão já conferiu o vínculo). */
export function organizacaoAtiva(usuario: UsuarioAutenticado): string {
  if (usuario.organizacaoId === null) throw PedidosErros.semOrganizacaoAtiva();
  return usuario.organizacaoId;
}

export function filtroPedidos(entrada: ListarPedidosEntrada): EntradaListarPedidos {
  return {
    pagina: entrada.pagina,
    tamanho: entrada.tamanho,
    ...(entrada.status === undefined ? {} : { status: entrada.status }),
    ...(entrada.nivel === undefined ? {} : { nivel: entrada.nivel }),
    ...(entrada.usuarioId === undefined ? {} : { usuarioId: entrada.usuarioId }),
    ...(entrada.de === undefined ? {} : { de: entrada.de }),
    ...(entrada.ate === undefined ? {} : { ate: entrada.ate }),
  };
}

export function paraPedidoResumo(resumo: PedidoResumo): PedidoResumoResposta {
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
    finalizadoEm: dados.finalizadoEm?.toISOString() ?? null,
  };
}

export function paraPedidoDetalhe(detalhe: PedidoDetalhe): PedidoDetalheResposta {
  const dados = detalhe.dados;
  return {
    id: dados.id,
    nivel: dados.nivel,
    status: dados.status,
    motivoCancelamento: dados.motivoCancelamento,
    precoCentavos: dados.preco.centavosComoNumero(),
    numeroTelefone: dados.numeroTelefone,
    codigoRecebido: dados.codigoRecebido,
    codigoRecebidoEm: dados.codigoRecebidoEm?.toISOString() ?? null,
    codigoApagado: dados.codigoApagadoEm !== null,
    janelaExpiraEm: dados.janelaExpiraEm.toISOString(),
    tentativaPrazoEm: dados.tentativaPrazoEm?.toISOString() ?? null,
    cancelavelApos: dados.cancelavelApos?.toISOString() ?? null,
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
    finalizadoEm: dados.finalizadoEm?.toISOString() ?? null,
  };
}
