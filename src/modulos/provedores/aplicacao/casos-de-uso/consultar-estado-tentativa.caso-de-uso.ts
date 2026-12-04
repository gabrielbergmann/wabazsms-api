import { Inject, Injectable } from '@nestjs/common';
import {
  LIMITADOR_REQUISICOES,
  type LimitadorRequisicoes,
} from '../../../../compartilhado/aplicacao/limitador-requisicoes.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ErroProvedor } from '../../dominio/erro-provedor';
import type { Tentativa } from '../../dominio/tentativa.entidade';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import type { EstadoConsultado } from '../portas/provedor-numeros.porta';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { EncerrarTentativaPeloProvedorCasoDeUso } from './encerrar-tentativa-pelo-provedor.caso-de-uso';
import { RegistrarCodigoCasoDeUso } from './registrar-codigo.caso-de-uso';
import { RegistrarFalhaProvedorCasoDeUso } from './registrar-falha-provedor.caso-de-uso';
import { RegistrarSucessoProvedorCasoDeUso } from './registrar-sucesso-provedor.caso-de-uso';

export interface ConsultarEstadoEntrada {
  tentativaId: string;
  /** Posição na cadeia de consultas; `null` = consulta avulsa pedida por webhook. */
  sequencia: number | null;
}

export type ResultadoConsultaEstado =
  'SEM_TENTATIVA' | 'NAO_PRECISA' | 'LIMITADA' | 'FALHOU' | EstadoConsultado['tipo'];

const ESPERANDO_CODIGO = new Set(['AGUARDANDO_CODIGO', 'CODIGO_RECEBIDO', 'CANCELAMENTO_PENDENTE']);

/**
 * Consulta o estado da tentativa no fornecedor (fluxo 2; RF17 a RF19). A consulta encadeada
 * se reagenda no intervalo do provedor enquanto a tentativa precisar (ADR-008); a avulsa do
 * webhook não reagenda. Respeita o limite de consultas por minuto do fornecedor (RNF04).
 */
@Injectable()
export class ConsultarEstadoTentativaCasoDeUso {
  constructor(
    private readonly registrarCodigo: RegistrarCodigoCasoDeUso,
    private readonly encerrar: EncerrarTentativaPeloProvedorCasoDeUso,
    private readonly registrarFalha: RegistrarFalhaProvedorCasoDeUso,
    private readonly registrarSucesso: RegistrarSucessoProvedorCasoDeUso,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(LIMITADOR_REQUISICOES) private readonly limitador: LimitadorRequisicoes,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: ConsultarEstadoEntrada): Promise<ResultadoConsultaEstado> {
    const tentativa = await this.tentativas.buscarPorId(entrada.tentativaId);
    if (tentativa === null) return 'SEM_TENTATIVA';
    const encadeada = entrada.sequencia !== null;
    const precisa = encadeada
      ? tentativa.precisaConsultar(this.relogio.agora())
      : ESPERANDO_CODIGO.has(tentativa.status);
    const provedor = await this.provedores.buscarPorId(tentativa.dados.provedorId);
    const referencia = tentativa.dados.referenciaExterna;
    if (!precisa || provedor === null || referencia === null) return 'NAO_PRECISA';

    const adaptador = this.registro.adaptadorPara(provedor);
    const capacidades = adaptador.capacidades();
    const intervaloMs = capacidades.intervaloConsultaSegundos * 1000;

    if (capacidades.limiteConsultasPorMinuto !== null) {
      const limite = await this.limitador.consumir(
        `provedores:${provedor.codigo}`,
        capacidades.limiteConsultasPorMinuto,
        60,
      );
      if (!limite.permitido) {
        await this.reagendar(entrada, Math.max(intervaloMs, limite.reiniciaEmSegundos * 1000));
        return 'LIMITADA';
      }
    }

    let estado: EstadoConsultado;
    try {
      estado = await adaptador.consultarEstado(referencia);
    } catch (erro) {
      if (!(erro instanceof ErroProvedor)) throw erro;
      await this.registrarFalha.executar({ provedorId: provedor.id, categoria: erro.categoria });
      await this.reagendarSePrecisar(entrada, tentativa.id, intervaloMs);
      return 'FALHOU';
    }
    await this.registrarSucesso.executar(provedor);
    await this.aplicar(tentativa, estado);
    await this.reagendarSePrecisar(entrada, tentativa.id, intervaloMs);
    return estado.tipo;
  }

  private async aplicar(tentativa: Tentativa, estado: EstadoConsultado): Promise<void> {
    if (estado.tipo === 'CODIGO_RECEBIDO') {
      await this.registrarCodigo.executar({
        tentativaId: tentativa.id,
        codigo: estado.codigo,
        textoSms: estado.textoSms,
      });
    } else if (estado.tipo === 'ENCERRADA_PELO_PROVEDOR') {
      await this.encerrar.executar(tentativa.id);
    }
  }

  private async reagendarSePrecisar(
    entrada: ConsultarEstadoEntrada,
    tentativaId: string,
    atrasoMs: number,
  ): Promise<void> {
    if (entrada.sequencia === null) return;
    const atual = await this.tentativas.buscarPorId(tentativaId);
    if (atual?.precisaConsultar(this.relogio.agora()) === true) {
      await this.reagendar(entrada, atrasoMs);
    }
  }

  private async reagendar(entrada: ConsultarEstadoEntrada, atrasoMs: number): Promise<void> {
    if (entrada.sequencia === null) return;
    await this.agendador.agendarConsulta(entrada.tentativaId, atrasoMs, entrada.sequencia + 1);
  }
}
