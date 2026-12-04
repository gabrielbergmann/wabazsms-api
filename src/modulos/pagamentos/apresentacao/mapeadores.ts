import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { PagamentosErros } from '../dominio/pagamentos.erros';
import type { Recarga } from '../dominio/recarga.entidade';
import type { RecargaResposta } from './recargas.esquemas';

/** Organização ativa da sessão (a guarda de permissão já conferiu o vínculo). */
export function organizacaoAtiva(usuario: UsuarioAutenticado): string {
  if (usuario.organizacaoId === null) throw PagamentosErros.semOrganizacaoAtiva();
  return usuario.organizacaoId;
}

export function paraRecargaResposta(recarga: Recarga): RecargaResposta {
  const props = recarga.paraProps();
  return {
    id: props.id,
    status: props.status,
    valorCentavos: props.valor.centavosComoNumero(),
    pix:
      props.copiaECola === null
        ? null
        : {
            copiaECola: props.copiaECola,
            qrCodeBase64: props.qrCodeBase64,
            linkPagamento: props.linkPagamento,
          },
    expiraEm: props.expiraEm?.toISOString() ?? null,
    confirmadaEm: props.confirmadaEm?.toISOString() ?? null,
    criadoEm: props.criadoEm.toISOString(),
    simulavel: recarga.simulavel,
  };
}
