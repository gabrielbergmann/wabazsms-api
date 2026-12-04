import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type { AtorOrganizacao } from '../aplicacao/casos-de-uso/ator-organizacao';
import type { ConviteConsulta } from '../aplicacao/casos-de-uso/consultar-convite.caso-de-uso';
import type { ConviteVisao } from '../aplicacao/casos-de-uso/convite-visao';
import type { MembroVisao } from '../aplicacao/casos-de-uso/membro-visao';
import type { PropsOrganizacao } from '../dominio/organizacao.entidade';
import { OrganizacoesErros } from '../dominio/organizacoes.erros';
import type {
  ConviteConsultaResposta,
  ConviteResposta,
  MembroResposta,
  OrganizacaoResposta,
} from './organizacoes.esquemas';

/** Ator da organização ativa, sempre da sessão (a guarda de permissão já conferiu o vínculo). */
export function atorDe(usuario: UsuarioAutenticado): AtorOrganizacao {
  if (usuario.organizacaoId === null) throw OrganizacoesErros.semOrganizacaoAtiva();
  return {
    usuarioId: usuario.usuarioId,
    organizacaoId: usuario.organizacaoId,
    ip: usuario.ip,
    rastreio: usuario.requestId,
  };
}

export function paraOrganizacaoResposta(
  organizacao: Readonly<PropsOrganizacao>,
): OrganizacaoResposta {
  return {
    id: organizacao.id,
    nome: organizacao.nome,
    documento: { tipo: organizacao.documentoTipo, numero: organizacao.documentoNumero },
    emailContato: organizacao.emailContato,
    telefone: organizacao.telefone,
    status: organizacao.status,
    criadoEm: organizacao.criadoEm.toISOString(),
  };
}

export function paraMembroResposta(membro: MembroVisao): MembroResposta {
  return {
    ...membro,
    ultimoAcessoEm: membro.ultimoAcessoEm?.toISOString() ?? null,
    criadoEm: membro.criadoEm.toISOString(),
  };
}

export function paraConviteResposta(convite: ConviteVisao): ConviteResposta {
  return {
    ...convite,
    expiraEm: convite.expiraEm.toISOString(),
    ultimoEnvioEm: convite.ultimoEnvioEm.toISOString(),
    aceitoEm: convite.aceitoEm?.toISOString() ?? null,
    criadoEm: convite.criadoEm.toISOString(),
  };
}

export function paraConviteConsultaResposta(consulta: ConviteConsulta): ConviteConsultaResposta {
  return { ...consulta, expiraEm: consulta.expiraEm.toISOString() };
}
