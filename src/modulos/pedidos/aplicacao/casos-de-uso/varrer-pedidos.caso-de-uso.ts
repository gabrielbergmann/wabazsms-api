import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Pedido } from '../../dominio/pedido.entidade';
import {
  NUMEROS_PORTA,
  type NumeroObtido,
  type NumerosPorta,
  type TentativaNumero,
} from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { AplicarNumeroPedido } from './aplicar-numero-pedido';
import { EncerrarTentativaPedidoCasoDeUso } from './encerrar-tentativa-pedido.caso-de-uso';
import { ExpirarPedidoCasoDeUso } from './expirar-pedido.caso-de-uso';
import { RegistrarCodigoPedidoCasoDeUso } from './registrar-codigo-pedido.caso-de-uso';

/** Pedido `CRIADO` há mais que isto ficou parado entre as transações (ADR-002). */
export const CRIADO_PARADO_SEGUNDOS = 30;
/** Prazo vencido há mais que isto: o job se perdeu (os jobs rodam no prazo). */
export const MARGEM_JOB_SEGUNDOS = 30;
/** Pedidos por etapa em cada varredura. */
export const LOTE_VARREDURA = 200;

const COM_NUMERO = new Set<TentativaNumero['status']>(['AGUARDANDO_CODIGO', 'CODIGO_RECEBIDO']);

export interface ResultadoVarredura {
  criadosResolvidos: number;
  codigosAplicados: number;
  prazosVencidos: number;
  janelasVencidas: number;
  falhas: number;
}

/**
 * RF31 (ADR-008): rede de segurança dos eventos em processo, a cada 60 s. Anexa a tentativa
 * com número ao pedido `CRIADO` parado (ou cancela e libera), aplica códigos que não chegaram
 * pelo evento e trata prazos e janelas vencidos sem job. Tudo idempotente; um pedido com
 * falha não impede os outros.
 */
@Injectable()
export class VarrerPedidosCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly aplicarNumero: AplicarNumeroPedido,
    private readonly registrarCodigo: RegistrarCodigoPedidoCasoDeUso,
    private readonly encerrar: EncerrarTentativaPedidoCasoDeUso,
    private readonly expirar: ExpirarPedidoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VarrerPedidosCasoDeUso.name);
  }

  async executar(): Promise<ResultadoVarredura> {
    const agora = this.relogio.agora();
    const resultado: ResultadoVarredura = {
      criadosResolvidos: 0,
      codigosAplicados: 0,
      prazosVencidos: 0,
      janelasVencidas: 0,
      falhas: 0,
    };
    const antes = (segundos: number): Date => new Date(agora.getTime() - segundos * 1000);

    for (const pedido of await this.pedidos.criadosAntesDe(
      antes(CRIADO_PARADO_SEGUNDOS),
      LOTE_VARREDURA,
    )) {
      if (await this.tentar(pedido, resultado, () => this.resolverCriado(pedido))) {
        resultado.criadosResolvidos += 1;
      }
    }
    for (const pedido of await this.pedidos.aguardandoCodigo(LOTE_VARREDURA)) {
      if (await this.tentar(pedido, resultado, () => this.aplicarCodigoPerdido(pedido))) {
        resultado.codigosAplicados += 1;
      }
    }
    const prazo = antes(MARGEM_JOB_SEGUNDOS);
    for (const pedido of await this.pedidos.aguardandoComPrazoVencido(prazo, LOTE_VARREDURA)) {
      const fim = () =>
        this.encerrar
          .executar({ pedidoId: pedido.id, origem: 'VARREDURA' })
          .then((fimTentativa) => fimTentativa !== 'IGNORADO');
      if (await this.tentar(pedido, resultado, fim)) resultado.prazosVencidos += 1;
    }
    for (const pedido of await this.pedidos.comCodigoEJanelaVencida(prazo, LOTE_VARREDURA)) {
      const concluir = () =>
        this.expirar.executar({ pedidoId: pedido.id }).then((fim) => fim !== 'IGNORADO');
      if (await this.tentar(pedido, resultado, concluir)) resultado.janelasVencidas += 1;
    }
    return resultado;
  }

  /** Queda entre a compra e a transação 2: anexa a tentativa da 005 ou cancela e libera. */
  private async resolverCriado(pedido: Pedido): Promise<boolean> {
    const tentativas = await this.numeros.listarTentativas(pedido.id);
    const comNumero = tentativas
      .filter((tentativa) => tentativa.ordem === 1 && COM_NUMERO.has(tentativa.status))
      .at(-1);
    const numero = comNumero === undefined ? null : numeroDaTentativa(comNumero, pedido);
    const final = await this.aplicarNumero.aplicar(pedido.id, 0, numero);
    if (
      comNumero !== undefined &&
      comNumero.codigo !== null &&
      final.status === 'AGUARDANDO_CODIGO'
    ) {
      await this.registrarCodigo.executar({ pedidoId: pedido.id, tentativaId: comNumero.id });
    }
    return true;
  }

  private async aplicarCodigoPerdido(pedido: Pedido): Promise<boolean> {
    const tentativaId = pedido.tentativaAtualId;
    if (tentativaId === null) return false;
    const tentativa = await this.numeros.consultarTentativa(tentativaId);
    if (tentativa.codigo === null) return false;
    const resultado = await this.registrarCodigo.executar({ pedidoId: pedido.id, tentativaId });
    return resultado === 'PRIMEIRO';
  }

  private async tentar(
    pedido: Pedido,
    resultado: ResultadoVarredura,
    acao: () => Promise<boolean>,
  ): Promise<boolean> {
    try {
      return await acao();
    } catch (erro) {
      resultado.falhas += 1;
      this.logger.error({ err: erro, pedidoId: pedido.id }, 'falha na varredura do pedido');
      return false;
    }
  }
}

function numeroDaTentativa(tentativa: TentativaNumero, pedido: Pedido): NumeroObtido | null {
  if (tentativa.numeroTelefone === null) return null;
  return {
    tentativaId: tentativa.id,
    numeroTelefone: tentativa.numeroTelefone,
    ordem: tentativa.ordem,
    cancelavelApos: tentativa.cancelavelApos ?? pedido.criadoEm,
    prazoMaximoProvedorEm: tentativa.prazoMaximoProvedorEm ?? pedido.janelaExpiraEm,
    suportaNovoSms: tentativa.suportaNovoSms,
  };
}
