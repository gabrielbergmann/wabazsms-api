import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../gerador-id.porta';
import { RELOGIO, type Relogio } from '../relogio.porta';
import {
  CHAVE_IDEMPOTENCIA_REPOSITORIO,
  type ChaveIdempotenciaRepositorio,
} from './chave-idempotencia.repositorio';
import { IdempotenciaErros } from './idempotencia.erros';

export const OPCOES_IDEMPOTENCIA = Symbol('OPCOES_IDEMPOTENCIA');

export interface OpcoesIdempotencia {
  validadeHoras: number;
  travaSegundos: number;
}

export interface RequisicaoIdempotente {
  organizacaoId: string;
  chave: string;
  metodo: string;
  rota: string;
  hashRequisicao: string;
}

export type InicioIdempotente =
  | { tipo: 'executar'; registroId: string }
  | { tipo: 'repetir'; statusResposta: number; corpoResposta: unknown };

const MS_POR_SEGUNDO = 1000;
const MS_POR_HORA = 3_600_000;

/**
 * Idempotência "reservar, executar, concluir" (ADR-001.5 da spec 001): a chave é reservada
 * antes de executar, a resposta é guardada ao concluir e a chave é liberada em erro.
 */
@Injectable()
export class ServicoIdempotencia {
  constructor(
    @Inject(CHAVE_IDEMPOTENCIA_REPOSITORIO)
    private readonly repositorio: ChaveIdempotenciaRepositorio,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDEMPOTENCIA) private readonly opcoes: OpcoesIdempotencia,
  ) {}

  async iniciar(requisicao: RequisicaoIdempotente): Promise<InicioIdempotente> {
    const agora = this.relogio.agora();
    const resultado = await this.repositorio.reservar(
      {
        id: this.geradorId.gerar(),
        ...requisicao,
        criadoEm: agora,
        travadaAte: new Date(agora.getTime() + this.opcoes.travaSegundos * MS_POR_SEGUNDO),
        expiraEm: new Date(agora.getTime() + this.opcoes.validadeHoras * MS_POR_HORA),
      },
      agora,
    );

    if (resultado.tipo === 'reservada') {
      return { tipo: 'executar', registroId: resultado.id };
    }

    const { registro } = resultado;
    if (registro.hashRequisicao !== requisicao.hashRequisicao) {
      throw IdempotenciaErros.corpoDiferente();
    }
    if (registro.estado === 'EM_PROCESSAMENTO' || registro.statusResposta === null) {
      throw IdempotenciaErros.emProcessamento();
    }
    return {
      tipo: 'repetir',
      statusResposta: registro.statusResposta,
      corpoResposta: registro.corpoResposta,
    };
  }

  async concluir(
    registroId: string,
    statusResposta: number,
    corpoResposta: unknown,
  ): Promise<void> {
    await this.repositorio.concluir(registroId, statusResposta, corpoResposta);
  }

  async liberar(registroId: string): Promise<void> {
    await this.repositorio.remover(registroId);
  }

  async limparVencidas(): Promise<number> {
    return this.repositorio.removerVencidas(this.relogio.agora());
  }
}
