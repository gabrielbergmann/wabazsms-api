import type {
  EtapaAtivacaoWaba,
  AtivacaoWaba,
  StatusAtivacaoWaba,
} from '../../dominio/ativacao-waba.entidade';
import {
  type BmMeta,
  type MotivoSaude,
  motivoWabaIndisponivel,
  type SituacaoContaMeta,
  type StatusBmMeta,
  type WabaMeta,
} from '../../dominio/conta-meta';

/** BM sem o token (RF06). */
export interface BmVisao {
  id: string;
  metaBmId: string;
  nome: string | null;
  status: StatusBmMeta;
  limiteMensagens: string | null;
  maxNumeros: number | null;
  motivoReautorizacao: string | null;
  conectadaEm: Date;
  ultimaSincronizacaoEm: Date | null;
  erroSincronizacao: string | null;
}

export interface WabaVisao {
  id: string;
  bmId: string;
  metaWabaId: string;
  nome: string | null;
  saude: string | null;
  motivosSaude: readonly MotivoSaude[];
  situacaoConta: SituacaoContaMeta;
  limiteMensagens: string | null;
  ultimoAlertaTipo: string | null;
  ultimoAlertaEm: Date | null;
  sincronizadaEm: Date | null;
  disponivelParaAtivacao: boolean;
  motivoIndisponivel: string | null;
}

/** Ativação sem o PIN (só a rota de PIN o devolve, RF22). */
export interface AtivacaoVisao {
  id: string;
  pedidoId: string;
  wabaId: string | null;
  nomeExibicao: string;
  numeroTelefone: string | null;
  etapa: EtapaAtivacaoWaba;
  status: StatusAtivacaoWaba;
  temPin: boolean;
  erro: { codigo: string; mensagem: string } | null;
  etapas: {
    numeroAdicionadoEm: Date | null;
    codigoSolicitadoEm: Date | null;
    codigoRecebidoEm: Date | null;
    codigoConfirmadoEm: Date | null;
    registradoEm: Date | null;
    falhouEm: Date | null;
  };
  criadoEm: Date;
  atualizadoEm: Date;
}

export function bmVisao(bm: BmMeta): BmVisao {
  return {
    id: bm.id,
    metaBmId: bm.metaBmId,
    nome: bm.nome,
    status: bm.status,
    limiteMensagens: bm.limiteMensagens,
    maxNumeros: bm.maxNumeros,
    motivoReautorizacao: bm.motivoReautorizacao,
    conectadaEm: bm.conectadaEm,
    ultimaSincronizacaoEm: bm.ultimaSincronizacaoEm,
    erroSincronizacao: bm.erroSincronizacao,
  };
}

/** WABA com a disponibilidade para ativação (BM conectada e conta sem restrição). */
export function wabaVisao(waba: WabaMeta, statusBm: StatusBmMeta): WabaVisao {
  const motivoConta = motivoWabaIndisponivel(waba.situacaoConta);
  const motivo =
    statusBm === 'EXIGE_REAUTORIZACAO' ? 'a BM precisa ser reconectada à Meta' : motivoConta;
  return {
    id: waba.id,
    bmId: waba.bmId,
    metaWabaId: waba.metaWabaId,
    nome: waba.nome,
    saude: waba.saude,
    motivosSaude: waba.motivosSaude,
    situacaoConta: waba.situacaoConta,
    limiteMensagens: waba.limiteMensagens,
    ultimoAlertaTipo: waba.ultimoAlertaTipo,
    ultimoAlertaEm: waba.ultimoAlertaEm,
    sincronizadaEm: waba.sincronizadaEm,
    disponivelParaAtivacao: motivo === null,
    motivoIndisponivel: motivo,
  };
}

export function ativacaoVisao(ativacao: AtivacaoWaba): AtivacaoVisao {
  const p = ativacao.paraProps();
  return {
    id: p.id,
    pedidoId: p.pedidoId,
    wabaId: p.wabaId,
    nomeExibicao: p.nomeExibicao,
    numeroTelefone: p.numeroTelefone,
    etapa: p.etapa,
    status: p.status,
    temPin: p.pinCifrado !== null,
    erro: p.erroCodigo === null ? null : { codigo: p.erroCodigo, mensagem: p.erroMensagem ?? '' },
    etapas: {
      numeroAdicionadoEm: p.numeroAdicionadoEm,
      codigoSolicitadoEm: p.codigoSolicitadoEm,
      codigoRecebidoEm: p.codigoRecebidoEm,
      codigoConfirmadoEm: p.codigoConfirmadoEm,
      registradoEm: p.registradoEm,
      falhouEm: p.falhouEm,
    },
    criadoEm: p.criadoEm,
    atualizadoEm: p.atualizadoEm,
  };
}

/** Contexto do segredo cifrado: amarra o token à BM e o PIN à ativação (porta `Cifrador`). */
export const contextoToken = (bmId: string): string => `meta-token:${bmId}`;
export const contextoPin = (ativacaoId: string): string => `meta-pin:${ativacaoId}`;
