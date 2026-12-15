import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import type { MotivoEncerramento, Tentativa } from '../../dominio/tentativa.entidade';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import type {
  ProvedorNumerosPorta,
  ResultadoCancelamentoProvedor,
} from '../portas/provedor-numeros.porta';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { RegistrarCodigoCasoDeUso } from './registrar-codigo.caso-de-uso';
import { RegistrarFalhaProvedorCasoDeUso } from './registrar-falha-provedor.caso-de-uso';

export interface CancelarTentativaEntrada {
  tentativaId: string;
  motivo: MotivoEncerramento;
  /**
   * `true` quando roda no job de repetição: erro temporário do fornecedor é relançado para o
   * BullMQ repetir com o backoff da fila (spec 001).
   */
  emSegundoPlano?: boolean;
}

export type ResultadoCancelamento = 'CANCELADA' | 'CANCELAMENTO_PENDENTE' | 'CODIGO_JA_RECEBIDO';

/**
 * Cancela a tentativa no fornecedor (RF20; fluxo 4). Síncrono para a 006: se o fornecedor
 * ainda não aceita (tempo mínimo) ou falha, fica `CANCELAMENTO_PENDENTE` e repete em segundo
 * plano; se o código já chegou, registra o código e devolve `CODIGO_JA_RECEBIDO`. Depois do
 * prazo máximo do fornecedor, o número já venceu lá: encerra localmente.
 */
@Injectable()
export class CancelarTentativaCasoDeUso {
  constructor(
    private readonly registrarCodigo: RegistrarCodigoCasoDeUso,
    private readonly registrarFalha: RegistrarFalhaProvedorCasoDeUso,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(entrada: CancelarTentativaEntrada): Promise<{ resultado: ResultadoCancelamento }> {
    const tentativa = await this.tentativas.buscarPorId(entrada.tentativaId);
    if (tentativa === null) throw ProvedoresErros.tentativaNaoEncontrada(entrada.tentativaId);
    if (tentativa.status === 'CODIGO_RECEBIDO' || tentativa.status === 'CONCLUIDA') {
      return { resultado: 'CODIGO_JA_RECEBIDO' };
    }
    const referencia = tentativa.dados.referenciaExterna;
    const provedor = await this.provedores.buscarPorId(tentativa.dados.provedorId);
    const pendente = tentativa.status === 'CANCELAMENTO_PENDENTE';
    if (
      (tentativa.status !== 'AGUARDANDO_CODIGO' && !pendente) ||
      referencia === null ||
      provedor === null
    ) {
      return { resultado: 'CANCELADA' };
    }
    const agora = this.relogio.agora();
    if (pendente && !tentativa.dentroDoPrazo(agora)) {
      await this.confirmarCancelamento(tentativa.id, entrada.motivo);
      return { resultado: 'CANCELADA' };
    }

    const adaptador = this.registro.adaptadorPara(provedor);
    let resposta: ResultadoCancelamentoProvedor;
    try {
      resposta = await adaptador.cancelar(referencia);
    } catch (erro) {
      if (!(erro instanceof ErroProvedor)) throw erro;
      await this.registrarFalha.executar({ provedorId: provedor.id, categoria: erro.categoria });
      if (entrada.emSegundoPlano === true && erro.temporario) throw erro;
      resposta = 'AINDA_NAO_PERMITIDO';
      if (await this.trouxeCodigo(tentativa, adaptador, referencia)) {
        return { resultado: 'CODIGO_JA_RECEBIDO' };
      }
    }

    if (resposta === 'NAO_CANCELAVEL') {
      if (await this.trouxeCodigo(tentativa, adaptador, referencia)) {
        return { resultado: 'CODIGO_JA_RECEBIDO' };
      }
      await this.confirmarCancelamento(tentativa.id, entrada.motivo);
      return { resultado: 'CANCELADA' };
    }
    if (resposta === 'CANCELADA') {
      await this.confirmarCancelamento(tentativa.id, entrada.motivo);
      return { resultado: 'CANCELADA' };
    }
    if (
      resposta === 'CODIGO_JA_RECEBIDO' &&
      (await this.trouxeCodigo(tentativa, adaptador, referencia))
    ) {
      return { resultado: 'CODIGO_JA_RECEBIDO' };
    }
    await this.marcarPendente(tentativa, entrada.motivo);
    return { resultado: 'CANCELAMENTO_PENDENTE' };
  }

  /** Lê o estado no fornecedor; se há código, registra (RF18) e devolve `true`. */
  private async trouxeCodigo(
    tentativa: Tentativa,
    adaptador: ProvedorNumerosPorta,
    referencia: string,
  ): Promise<boolean> {
    try {
      const estado = await adaptador.consultarEstado(referencia);
      if (estado.tipo !== 'CODIGO_RECEBIDO') return false;
      await this.registrarCodigo.executar({
        tentativaId: tentativa.id,
        codigo: estado.codigo,
        textoSms: estado.textoSms,
      });
      return true;
    } catch (erro) {
      if (erro instanceof ErroProvedor) return false;
      throw erro;
    }
  }

  private async confirmarCancelamento(
    tentativaId: string,
    motivo: MotivoEncerramento,
  ): Promise<void> {
    await this.transacao.emTransacao(async () => {
      const bloqueada = await this.tentativas.bloquearPorId(tentativaId);
      if (bloqueada?.cancelar(motivo, this.relogio.agora()) === true) {
        await this.tentativas.salvar(bloqueada);
      }
    });
  }

  private async marcarPendente(tentativa: Tentativa, motivo: MotivoEncerramento): Promise<void> {
    const agora = this.relogio.agora();
    const liberadoEm = tentativa.dados.cancelavelApos?.getTime() ?? 0;
    const atrasoMs =
      liberadoEm > agora.getTime()
        ? liberadoEm - agora.getTime() + 1000
        : this.opcoes.repeticaoSegundos * 1000;
    await this.transacao.emTransacao(async () => {
      const bloqueada = await this.tentativas.bloquearPorId(tentativa.id);
      if (bloqueada?.marcarCancelamentoPendente(motivo, agora) !== true) return;
      await this.tentativas.salvar(bloqueada);
      this.transacao.aposConfirmar(() =>
        this.agendador.agendarCancelamento(tentativa.id, motivo, atrasoMs),
      );
    });
  }
}
