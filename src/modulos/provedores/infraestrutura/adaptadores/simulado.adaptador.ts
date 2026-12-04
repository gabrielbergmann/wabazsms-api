import { randomInt, randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import type { Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type {
  CapacidadesProvedor,
  EstadoConsultado,
  NumeroComprado,
  OfertaConsultada,
  ProvedorNumerosPorta,
  ResultadoCancelamentoProvedor,
} from '../../aplicacao/portas/provedor-numeros.porta';
import { ErroProvedor } from '../../dominio/erro-provedor';

export const COMPORTAMENTOS_SIMULADO = ['ENTREGA', 'SEM_CODIGO', 'SEM_NUMERO', 'LENTO'] as const;
export type ComportamentoSimulado = (typeof COMPORTAMENTOS_SIMULADO)[number];

/** Ativação guardada pelo Simulado (Redis `simulado:ativacao:<referencia>`, 1 h). */
export interface AtivacaoSimulada {
  criadaEmMs: number;
  status: 'ABERTA' | 'CANCELADA' | 'CONCLUIDA';
  /** Códigos em ordem; cada um aparece a partir de `disponivelEmMs`. */
  codigos: { valor: string; disponivelEmMs: number }[];
}

export interface ArmazenamentoSimulado {
  gravar(referencia: string, ativacao: AtivacaoSimulada): Promise<void>;
  ler(referencia: string): Promise<AtivacaoSimulada | null>;
}

export interface OpcoesSimulado {
  atrasoCodigoSegundos: number;
  comportamento: ComportamentoSimulado;
  custoCentavos: bigint;
  compraTimeoutMs: number;
}

const SALDO_SIMULADO_CENTAVOS = 1_000_000n;
const QUANTIDADE_SIMULADA = 999;

/**
 * Provedor Simulado para o ambiente local (RF04, DP-16, ADR-011): número `+55119` + 8
 * dígitos na hora e código de 6 dígitos depois do atraso. Comportamentos para testar troca e
 * expiração: `SEM_CODIGO`, `SEM_NUMERO` e `LENTO` (compra estoura o tempo limite).
 */
export class SimuladoAdaptador implements ProvedorNumerosPorta {
  readonly codigo = 'SIMULADO' as const;

  constructor(
    private readonly caps: CapacidadesProvedor,
    private readonly armazenamento: ArmazenamentoSimulado,
    private readonly relogio: Relogio,
    private readonly opcoes: OpcoesSimulado,
  ) {}

  capacidades(): CapacidadesProvedor {
    return this.caps;
  }

  consultarOferta(): Promise<OfertaConsultada> {
    const custo = Dinheiro.deCentavos(this.opcoes.custoCentavos);
    return Promise.resolve({
      disponivel: true,
      quantidade: QUANTIDADE_SIMULADA,
      custo,
      custoPremium: custo,
      taxaDeclarada: null,
    });
  }

  async comprarNumero(): Promise<NumeroComprado> {
    if (this.opcoes.comportamento === 'SEM_NUMERO') throw this.erro('compra', 'SEM_NUMERO');
    if (this.opcoes.comportamento === 'LENTO') {
      await esperar(this.opcoes.compraTimeoutMs);
      throw new ErroProvedor({
        provedor: this.codigo,
        operacao: 'compra',
        categoria: 'INDISPONIVEL',
        detalhe: 'tempo esgotado',
        tempoEsgotado: true,
      });
    }
    const agoraMs = this.relogio.agora().getTime();
    const referencia = `sim-${randomUUID()}`;
    await this.armazenamento.gravar(referencia, {
      criadaEmMs: agoraMs,
      status: 'ABERTA',
      codigos:
        this.opcoes.comportamento === 'SEM_CODIGO'
          ? []
          : [
              {
                valor: novoCodigo(),
                disponivelEmMs: agoraMs + this.opcoes.atrasoCodigoSegundos * 1000,
              },
            ],
    });
    return {
      referenciaExterna: referencia,
      numeroTelefone: `+55119${String(randomInt(0, 100_000_000)).padStart(8, '0')}`,
      operadora: 'simulada',
      custo: Dinheiro.deCentavos(this.opcoes.custoCentavos),
    };
  }

  async consultarEstado(referenciaExterna: string): Promise<EstadoConsultado> {
    const ativacao = await this.armazenamento.ler(referenciaExterna);
    if (ativacao === null || ativacao.status === 'CANCELADA')
      return { tipo: 'ENCERRADA_PELO_PROVEDOR' };
    const agoraMs = this.relogio.agora().getTime();
    const codigo = codigoDisponivel(ativacao, agoraMs);
    if (codigo !== null) {
      return { tipo: 'CODIGO_RECEBIDO', codigo, textoSms: `Seu codigo do WhatsApp: ${codigo}` };
    }
    if (agoraMs >= ativacao.criadaEmMs + this.caps.janelaMaximaSegundos * 1000) {
      return { tipo: 'ENCERRADA_PELO_PROVEDOR' };
    }
    return { tipo: 'AGUARDANDO_CODIGO' };
  }

  async pedirNovoSms(referenciaExterna: string): Promise<void> {
    const ativacao = await this.lerAberta(referenciaExterna, 'novo_sms');
    const agoraMs = this.relogio.agora().getTime();
    if (codigoDisponivel(ativacao, agoraMs) === null)
      throw this.erro('novo_sms', 'RESPOSTA_DESCONHECIDA');
    ativacao.codigos.push({
      valor: novoCodigo(),
      disponivelEmMs: agoraMs + this.opcoes.atrasoCodigoSegundos * 1000,
    });
    await this.armazenamento.gravar(referenciaExterna, ativacao);
  }

  async concluir(referenciaExterna: string): Promise<void> {
    const ativacao = await this.lerAberta(referenciaExterna, 'concluir');
    await this.armazenamento.gravar(referenciaExterna, { ...ativacao, status: 'CONCLUIDA' });
  }

  async cancelar(referenciaExterna: string): Promise<ResultadoCancelamentoProvedor> {
    const ativacao = await this.armazenamento.ler(referenciaExterna);
    if (ativacao === null || ativacao.status === 'CANCELADA') return 'CANCELADA';
    const agoraMs = this.relogio.agora().getTime();
    if (codigoDisponivel(ativacao, agoraMs) !== null) return 'CODIGO_JA_RECEBIDO';
    if (agoraMs < ativacao.criadaEmMs + this.caps.cancelamentoMinimoSegundos * 1000) {
      return 'AINDA_NAO_PERMITIDO';
    }
    await this.armazenamento.gravar(referenciaExterna, { ...ativacao, status: 'CANCELADA' });
    return 'CANCELADA';
  }

  consultarSaldo(): Promise<Dinheiro> {
    return Promise.resolve(Dinheiro.deCentavos(SALDO_SIMULADO_CENTAVOS));
  }

  private async lerAberta(referencia: string, operacao: string): Promise<AtivacaoSimulada> {
    const ativacao = await this.armazenamento.ler(referencia);
    if (ativacao?.status !== 'ABERTA') throw this.erro(operacao, 'RESPOSTA_DESCONHECIDA');
    return ativacao;
  }

  private erro(operacao: string, categoria: ErroProvedor['categoria']): ErroProvedor {
    return new ErroProvedor({ provedor: this.codigo, operacao, categoria, detalhe: 'simulado' });
  }
}

function novoCodigo(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Último código já liberado, ou `null`. */
function codigoDisponivel(ativacao: AtivacaoSimulada, agoraMs: number): string | null {
  const liberados = ativacao.codigos.filter((codigo) => codigo.disponivelEmMs <= agoraMs);
  return liberados.at(-1)?.valor ?? null;
}

export const ARMAZENAMENTO_SIMULADO = Symbol('ARMAZENAMENTO_SIMULADO');
