import type { Tentativa, StatusTentativa } from '../../dominio/tentativa.entidade';

/**
 * Tentativa vista pelo módulo de pedidos (006): sem provedor, custo nem referência externa
 * (ADR-001). O código só sai por aqui e pelos casos de uso da 006 que o mostram ao cliente.
 */
export interface TentativaVisao {
  id: string;
  pedidoId: string;
  ordem: number;
  status: StatusTentativa;
  numeroTelefone: string | null;
  codigo: string | null;
  codigoRecebidoEm: Date | null;
  cancelavelApos: Date | null;
  prazoMaximoProvedorEm: Date | null;
  suportaNovoSms: boolean;
  novoSmsSolicitadoEm: Date | null;
}

export function visaoDaTentativa(tentativa: Tentativa, suportaNovoSms: boolean): TentativaVisao {
  const dados = tentativa.dados;
  return {
    id: dados.id,
    pedidoId: dados.pedidoId,
    ordem: dados.ordem,
    status: dados.status,
    numeroTelefone: dados.numeroTelefone,
    codigo: dados.codigo,
    codigoRecebidoEm: dados.codigoRecebidoEm,
    cancelavelApos: dados.cancelavelApos,
    prazoMaximoProvedorEm: dados.prazoMaximoProvedorEm,
    suportaNovoSms,
    novoSmsSolicitadoEm: dados.novoSmsSolicitadoEm,
  };
}
