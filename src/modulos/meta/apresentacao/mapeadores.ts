import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type { AtivacaoVisao, BmVisao, WabaVisao } from '../aplicacao/casos-de-uso/visoes-meta';
import type { NumeroWaba } from '../dominio/conta-meta';
import { MetaErros } from '../dominio/meta.erros';
import type {
  AtivacaoResposta,
  BmResposta,
  ListaNumerosResposta,
  WabaResposta,
} from './meta.esquemas';

export function organizacaoAtiva(usuario: UsuarioAutenticado): string {
  if (usuario.organizacaoId === null) throw MetaErros.semOrganizacaoAtiva();
  return usuario.organizacaoId;
}

const iso = (data: Date | null): string | null => data?.toISOString() ?? null;

export function paraBm(bm: BmVisao): BmResposta {
  return {
    ...bm,
    conectadaEm: bm.conectadaEm.toISOString(),
    ultimaSincronizacaoEm: iso(bm.ultimaSincronizacaoEm),
  };
}

export function paraWaba(waba: WabaVisao): WabaResposta {
  return {
    ...waba,
    motivosSaude: [...waba.motivosSaude],
    ultimoAlertaEm: iso(waba.ultimoAlertaEm),
    sincronizadaEm: iso(waba.sincronizadaEm),
  };
}

export function paraNumero(numero: NumeroWaba): ListaNumerosResposta['itens'][number] {
  return {
    id: numero.id,
    metaNumeroId: numero.metaNumeroId,
    numeroExibicao: numero.numeroExibicao,
    nomeVerificado: numero.nomeVerificado,
    statusNome: numero.statusNome,
    nomeSolicitado: numero.nomeSolicitado,
    decisaoNome: numero.decisaoNome,
    motivoRecusaNome: numero.motivoRecusaNome,
    statusVerificacao: numero.statusVerificacao,
    status: numero.status,
    qualidade: numero.qualidade,
    plataforma: numero.plataforma,
    vazao: numero.vazao,
    saude: numero.saude,
    limiteMensagens: numero.limiteMensagens,
    sincronizadoEm: numero.sincronizadoEm.toISOString(),
  };
}

export function paraAtivacao(ativacao: AtivacaoVisao): AtivacaoResposta {
  const { etapas } = ativacao;
  return {
    ...ativacao,
    etapas: {
      numeroAdicionadoEm: iso(etapas.numeroAdicionadoEm),
      codigoSolicitadoEm: iso(etapas.codigoSolicitadoEm),
      codigoRecebidoEm: iso(etapas.codigoRecebidoEm),
      codigoConfirmadoEm: iso(etapas.codigoConfirmadoEm),
      registradoEm: iso(etapas.registradoEm),
      falhouEm: iso(etapas.falhouEm),
    },
    criadoEm: ativacao.criadoEm.toISOString(),
    atualizadoEm: ativacao.atualizadoEm.toISOString(),
  };
}
