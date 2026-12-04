import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Tentativa } from '../../dominio/tentativa.entidade';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { EncerrarTentativaPeloProvedorCasoDeUso } from './encerrar-tentativa-pelo-provedor.caso-de-uso';

/** Compra sem resposta há mais que isto vira `INCERTA` (fluxo 9). */
const COMPRA_PRESA_MS = 120_000;
/** Folga depois do prazo do fornecedor antes de encerrar localmente. */
const FOLGA_PRAZO_MS = 60_000;
const LIMITE_POR_VARREDURA = 500;

export interface ResultadoVarredura {
  incertas: number;
  consultasReagendadas: number;
  cancelamentosReagendados: number;
  encerradasPorPrazo: number;
}

/**
 * Rede de segurança da fila (fluxo 9; ADR-008): compra presa vira `INCERTA`, tentativa que
 * precisa de consulta ou cancelamento sem job ganha um job novo, e a que passou do prazo do
 * fornecedor sem código é encerrada (o número já venceu lá).
 */
@Injectable()
export class VarrerTentativasCasoDeUso {
  constructor(
    private readonly encerrar: EncerrarTentativaPeloProvedorCasoDeUso,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(): Promise<ResultadoVarredura> {
    const agora = this.relogio.agora();
    const [emAndamento, comConsulta, comCancelamento] = await Promise.all([
      this.tentativas.listarEmAndamento(
        ['COMPRANDO', 'AGUARDANDO_CODIGO', 'CODIGO_RECEBIDO', 'CANCELAMENTO_PENDENTE'],
        LIMITE_POR_VARREDURA,
      ),
      this.agendador.tentativasComJob('consulta'),
      this.agendador.tentativasComJob('cancelamento'),
    ]);
    const resultado: ResultadoVarredura = {
      incertas: 0,
      consultasReagendadas: 0,
      cancelamentosReagendados: 0,
      encerradasPorPrazo: 0,
    };

    for (const tentativa of emAndamento) {
      const status = tentativa.status;
      if (status === 'COMPRANDO') {
        if (agora.getTime() - tentativa.dados.criadoEm.getTime() > COMPRA_PRESA_MS) {
          if (await this.marcarIncerta(tentativa.id)) resultado.incertas += 1;
        }
      } else if (status === 'CANCELAMENTO_PENDENTE') {
        if (!comCancelamento.has(tentativa.id)) {
          await this.agendador.agendarCancelamento(
            tentativa.id,
            tentativa.dados.motivoEncerramento ?? 'EXPIRACAO',
            0,
          );
          resultado.cancelamentosReagendados += 1;
        }
      } else if (tentativa.precisaConsultar(agora)) {
        if (!comConsulta.has(tentativa.id)) {
          await this.agendador.agendarConsulta(tentativa.id, 0, agora.getTime());
          resultado.consultasReagendadas += 1;
        }
      } else if (status === 'AGUARDANDO_CODIGO' && passouDoPrazo(tentativa, agora)) {
        if (await this.encerrar.executar(tentativa.id)) resultado.encerradasPorPrazo += 1;
      }
    }
    return resultado;
  }

  private async marcarIncerta(tentativaId: string): Promise<boolean> {
    return this.transacao.emTransacao(async () => {
      const bloqueada = await this.tentativas.bloquearPorId(tentativaId);
      if (bloqueada?.marcarIncerta(this.relogio.agora()) !== true) return false;
      await this.tentativas.salvar(bloqueada);
      return true;
    });
  }
}

function passouDoPrazo(tentativa: Tentativa, agora: Date): boolean {
  const prazo = tentativa.dados.prazoMaximoProvedorEm;
  return prazo !== null && agora.getTime() > prazo.getTime() + FOLGA_PRAZO_MS;
}
