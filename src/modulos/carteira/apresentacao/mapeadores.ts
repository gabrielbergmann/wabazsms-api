import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type { ResumoCarteira } from '../aplicacao/casos-de-uso/obter-carteira.caso-de-uso';
import type { FiltroExtrato } from '../aplicacao/casos-de-uso/listar-lancamentos.caso-de-uso';
import { CarteiraErros } from '../dominio/carteira.erros';
import type { Lancamento } from '../dominio/lancamento.entidade';
import type {
  CarteiraResumoResposta,
  FiltroExtratoEntrada,
  LancamentoResposta,
} from './carteira.esquemas';

/** Organização ativa da sessão (a guarda de permissão já conferiu o vínculo). */
export function organizacaoAtiva(usuario: UsuarioAutenticado): string {
  if (usuario.organizacaoId === null) throw CarteiraErros.semOrganizacaoAtiva();
  return usuario.organizacaoId;
}

export function filtroExtrato(organizacaoId: string, entrada: FiltroExtratoEntrada): FiltroExtrato {
  return {
    organizacaoId,
    ...(entrada.tipo === undefined ? {} : { tipos: entrada.tipo }),
    ...(entrada.de === undefined ? {} : { de: entrada.de }),
    ...(entrada.ate === undefined ? {} : { ate: entrada.ate }),
  };
}

export function paraCarteiraResumo(resumo: ResumoCarteira): CarteiraResumoResposta {
  return {
    saldoDisponivelCentavos: resumo.saldoDisponivel.centavosComoNumero(),
    saldoReservadoCentavos: resumo.saldoReservado.centavosComoNumero(),
    termos: resumo.termos,
    recarga: {
      minimaCentavos: resumo.recarga.minima.centavosComoNumero(),
      maximaCentavos: resumo.recarga.maxima.centavosComoNumero(),
    },
  };
}

export function paraLancamentoResposta(lancamento: Lancamento): LancamentoResposta {
  const props = lancamento.paraProps();
  return {
    id: props.id,
    tipo: props.tipo,
    valorCentavos: props.valor.centavosComoNumero(),
    efeitoDisponivelCentavos: props.efeitoDisponivel.centavosComoNumero(),
    efeitoReservadoCentavos: props.efeitoReservado.centavosComoNumero(),
    saldoDisponivelAposCentavos: props.saldoDisponivelApos.centavosComoNumero(),
    saldoReservadoAposCentavos: props.saldoReservadoApos.centavosComoNumero(),
    referencia: { tipo: props.referencia.tipo, id: props.referencia.id },
    descricao: props.descricao,
    criadoEm: props.criadoEm.toISOString(),
  };
}
