import type {
  ChaveIdempotenciaExistente,
  ChaveIdempotenciaRepositorio,
  NovaChaveIdempotencia,
  ResultadoReserva,
} from '../../src/compartilhado/aplicacao/idempotencia/chave-idempotencia.repositorio';

interface Registro extends ChaveIdempotenciaExistente {
  organizacaoId: string;
  chave: string;
  travadaAte: Date;
  expiraEm: Date;
}

/** Repositório em memória para testes unitários (mesmas regras do repositório Prisma). */
export class ChaveIdempotenciaRepositorioMemoria implements ChaveIdempotenciaRepositorio {
  readonly registros = new Map<string, Registro>();

  reservar(nova: NovaChaveIdempotencia, agora: Date): Promise<ResultadoReserva> {
    const indice = `${nova.organizacaoId}:${nova.chave}`;
    const atual = this.registros.get(indice);
    const podeAssumir =
      atual === undefined ||
      atual.expiraEm <= agora ||
      (atual.estado === 'EM_PROCESSAMENTO' &&
        atual.travadaAte <= agora &&
        atual.hashRequisicao === nova.hashRequisicao);
    if (!podeAssumir) {
      return Promise.resolve({ tipo: 'existente', registro: { ...atual } });
    }
    this.registros.set(indice, {
      id: nova.id,
      organizacaoId: nova.organizacaoId,
      chave: nova.chave,
      hashRequisicao: nova.hashRequisicao,
      estado: 'EM_PROCESSAMENTO',
      statusResposta: null,
      corpoResposta: null,
      travadaAte: nova.travadaAte,
      expiraEm: nova.expiraEm,
    });
    return Promise.resolve({ tipo: 'reservada', id: nova.id });
  }

  concluir(id: string, statusResposta: number, corpoResposta: unknown): Promise<void> {
    for (const registro of this.registros.values()) {
      if (registro.id === id) {
        Object.assign(registro, { estado: 'CONCLUIDA', statusResposta, corpoResposta });
      }
    }
    return Promise.resolve();
  }

  remover(id: string): Promise<void> {
    for (const [indice, registro] of this.registros) {
      if (registro.id === id) this.registros.delete(indice);
    }
    return Promise.resolve();
  }

  removerVencidas(agora: Date): Promise<number> {
    let removidas = 0;
    for (const [indice, registro] of this.registros) {
      if (registro.expiraEm <= agora) {
        this.registros.delete(indice);
        removidas++;
      }
    }
    return Promise.resolve(removidas);
  }
}
