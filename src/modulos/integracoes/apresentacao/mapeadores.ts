import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { obterContextoRequisicao } from '../../../compartilhado/apresentacao/contexto-requisicao';
import type { AutorChaveApi, FiltroPedidosPublicos } from '../aplicacao/contratos-publicos';
import type { ChaveApiCriada } from '../aplicacao/casos-de-uso/criar-chave-api.caso-de-uso';
import type { WebhookCriado } from '../aplicacao/casos-de-uso/criar-webhook.caso-de-uso';
import type { EntregaComTentativas } from '../aplicacao/casos-de-uso/obter-entrega-webhook.caso-de-uso';
import type { ChaveApiVisao, WebhookVisao } from '../aplicacao/casos-de-uso/visoes-integracoes';
import type { EntregaWebhook } from '../dominio/entrega-webhook.entidade';
import { IntegracoesErros } from '../dominio/integracoes.erros';
import type {
  ChaveApiCriadaResposta,
  ChaveApiResposta,
  EntregaWebhookDetalheResposta,
  EntregaWebhookResumoResposta,
  ListarPedidosPublicosEntrada,
  WebhookCriadoResposta,
  WebhookResposta,
} from './integracoes.esquemas';

/** Texto fixo da criação (spec 009, Contratos): a chave não aparece de novo. */
export const AVISO_CHAVE_CRIADA =
  'Copie a chave agora. Por segurança, ela não será mostrada de novo.';

/** Organização ativa da sessão (a guarda de permissão já conferiu o vínculo e o perfil). */
export function organizacaoAtiva(usuario: UsuarioAutenticado): string {
  if (usuario.organizacaoId === null) throw IntegracoesErros.semOrganizacaoAtiva();
  return usuario.organizacaoId;
}

/** IP e id da requisição para a auditoria. */
export const rastreioDaSessao = (
  usuario: UsuarioAutenticado,
): { ip: string; rastreio: string } => ({
  ip: usuario.ip,
  rastreio: usuario.requestId,
});

/**
 * Quem age pela chave (ADR-003), como a `GuardaChaveApi` gravou no contexto. Falha fechada se a
 * rota não passou pela guarda.
 */
export function autorDaChave(req: Parameters<typeof obterContextoRequisicao>[0]): AutorChaveApi {
  const contexto = obterContextoRequisicao(req);
  const { organizacaoId, usuarioId, chaveApiId } = contexto;
  if (organizacaoId === undefined || usuarioId === undefined || chaveApiId === undefined) {
    throw IntegracoesErros.chaveAusente();
  }
  return { organizacaoId, usuarioId, chaveApiId, ip: contexto.ip, rastreio: contexto.requestId };
}

const iso = (data: Date | null): string | null => data?.toISOString() ?? null;

export function paraChaveApi(visao: ChaveApiVisao): ChaveApiResposta {
  return {
    id: visao.id,
    nome: visao.nome,
    prefixo: visao.prefixo,
    escopos: visao.escopos,
    ipsPermitidos: visao.ipsPermitidos,
    situacao: visao.situacao,
    criadaPor: visao.criadaPor,
    criadaEm: visao.criadaEm.toISOString(),
    revogadaEm: iso(visao.revogadaEm),
    ultimoUsoEm: iso(visao.ultimoUsoEm),
    ultimoUsoIp: visao.ultimoUsoIp,
  };
}

export function paraChaveApiCriada(criada: ChaveApiCriada): ChaveApiCriadaResposta {
  const { visao } = criada;
  return {
    id: visao.id,
    nome: visao.nome,
    prefixo: visao.prefixo,
    chave: criada.chave,
    escopos: visao.escopos,
    ipsPermitidos: visao.ipsPermitidos,
    criadaEm: visao.criadaEm.toISOString(),
    aviso: AVISO_CHAVE_CRIADA,
  };
}

export function paraWebhook(visao: WebhookVisao): WebhookResposta {
  return {
    id: visao.id,
    url: visao.url,
    descricao: visao.descricao,
    eventos: visao.eventos,
    ativo: visao.ativo,
    falhasSeguidas: visao.falhasSeguidas,
    desativadoMotivo: visao.desativadoMotivo,
    desativadoEm: iso(visao.desativadoEm),
    criadoEm: visao.criadoEm.toISOString(),
    atualizadoEm: visao.atualizadoEm.toISOString(),
  };
}

export function paraWebhookCriado(criado: WebhookCriado): WebhookCriadoResposta {
  return { ...paraWebhook(criado.visao), segredo: criado.segredo };
}

export function paraEntregaResumo(entrega: EntregaWebhook): EntregaWebhookResumoResposta {
  const props = entrega.paraProps();
  return {
    id: props.id,
    webhookId: props.webhookId,
    eventoId: props.eventoId,
    tipoEvento: props.tipoEvento,
    status: props.status,
    tentativas: props.tentativas,
    reenvios: props.reenvios,
    ultimoStatusHttp: props.ultimoStatusHttp,
    ultimoErro: props.ultimoErro,
    entregueEm: iso(props.entregueEm),
    criadoEm: props.criadoEm.toISOString(),
    atualizadoEm: props.atualizadoEm.toISOString(),
  };
}

export function paraEntregaDetalhe(detalhe: EntregaComTentativas): EntregaWebhookDetalheResposta {
  return {
    ...paraEntregaResumo(detalhe.entrega),
    corpo: detalhe.entrega.corpo,
    historicoTentativas: detalhe.tentativas.map((tentativa) => ({
      numero: tentativa.numero,
      statusHttp: tentativa.statusHttp,
      duracaoMs: tentativa.duracaoMs,
      erro: tentativa.erro,
      iniciadaEm: tentativa.iniciadaEm.toISOString(),
    })),
  };
}

export function filtroPedidosPublicos(
  entrada: ListarPedidosPublicosEntrada,
): FiltroPedidosPublicos {
  return {
    pagina: entrada.pagina,
    tamanho: entrada.tamanho,
    ...(entrada.status === undefined ? {} : { status: entrada.status }),
    ...(entrada.nivel === undefined ? {} : { nivel: entrada.nivel }),
    ...(entrada.de === undefined ? {} : { de: entrada.de }),
    ...(entrada.ate === undefined ? {} : { ate: entrada.ate }),
  };
}
