import { type ChaveApi, prefixoExibido } from '../../dominio/chave-api.entidade';
import type { EscopoChaveApi } from '../../dominio/escopo-chave-api';
import { IntegracoesErros } from '../../dominio/integracoes.erros';
import type { RegrasUrlWebhook } from '../../dominio/url-webhook.valor';
import type { TipoEventoWebhook } from '../../dominio/tipo-evento-webhook';
import type { WebhookSaida } from '../../dominio/webhook-saida.entidade';
import type { OpcoesIntegracoes } from '../opcoes-integracoes';
import type { ValidadorDestinoPorta } from '../portas/validador-destino.porta';

/** Chave na listagem (RF02): nunca leva o segredo nem o hash. */
export interface ChaveApiVisao {
  id: string;
  nome: string;
  /** `wsms_<prefixo>`. */
  prefixo: string;
  escopos: EscopoChaveApi[];
  ipsPermitidos: string[];
  situacao: 'ATIVA' | 'REVOGADA';
  criadaPor: { id: string; nome: string };
  criadaEm: Date;
  revogadaEm: Date | null;
  ultimoUsoEm: Date | null;
  ultimoUsoIp: string | null;
}

export function visaoChave(chave: ChaveApi, nomes: ReadonlyMap<string, string>): ChaveApiVisao {
  const props = chave.paraProps();
  return {
    id: props.id,
    nome: props.nome,
    prefixo: prefixoExibido(props.prefixo),
    escopos: [...props.escopos],
    ipsPermitidos: props.ipsPermitidos.paraTextos(),
    situacao: chave.situacao,
    criadaPor: { id: props.criadaPorUsuarioId, nome: nomes.get(props.criadaPorUsuarioId) ?? '' },
    criadaEm: props.criadaEm,
    revogadaEm: props.revogadaEm,
    ultimoUsoEm: props.ultimoUsoEm,
    ultimoUsoIp: props.ultimoUsoIp,
  };
}

/** Webhook nas respostas (RF19): nunca leva o segredo, nem cifrado. */
export interface WebhookVisao {
  id: string;
  url: string;
  descricao: string | null;
  eventos: TipoEventoWebhook[];
  ativo: boolean;
  falhasSeguidas: number;
  desativadoMotivo: string | null;
  desativadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export function visaoWebhook(webhook: WebhookSaida): WebhookVisao {
  const props = webhook.paraProps();
  return {
    id: props.id,
    url: props.url,
    descricao: props.descricao,
    eventos: [...props.eventos],
    ativo: props.ativo,
    falhasSeguidas: props.falhasSeguidas,
    desativadoMotivo: props.desativadoMotivo,
    desativadoEm: props.desativadoEm,
    criadoEm: props.criadoEm,
    atualizadoEm: props.atualizadoEm,
  };
}

/** Recurso de outra organização responde como inexistente (isolamento, RNF-04 do PRD). */
export function chaveDaOrganizacao(chave: ChaveApi | null, organizacaoId: string): ChaveApi {
  if (chave?.organizacaoId !== organizacaoId) throw IntegracoesErros.chaveNaoEncontrada();
  return chave;
}

export function webhookDaOrganizacao(
  webhook: WebhookSaida | null,
  organizacaoId: string,
): WebhookSaida {
  if (webhook?.organizacaoId !== organizacaoId) throw IntegracoesErros.webhookNaoEncontrado();
  return webhook;
}

/** Contexto do `Cifrador`: o segredo só decifra no registro dono dele. */
export const contextoSegredoWebhook = (webhookId: string): string => `webhook-segredo:${webhookId}`;

export function regrasUrl(
  opcoes: OpcoesIntegracoes,
  validador: ValidadorDestinoPorta,
): RegrasUrlWebhook {
  return {
    exigirHttps: opcoes.exigirHttps,
    redePrivadaPermitida: opcoes.redePrivadaPermitida,
    enderecoProibido: (ip) => validador.enderecoProibido(ip),
  };
}

/** Só o host vai para auditoria e log: a URL pode trazer token na consulta. */
export function hostDaUrl(url: string): string {
  return new URL(url).host;
}

/** Campos opcionais de rastreio da auditoria (IP e id da requisição). */
export function rastreioAuditoria(entrada: { ip?: string; rastreio?: string }): {
  ip?: string;
  rastreio?: string;
} {
  return {
    ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
    ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
  };
}
