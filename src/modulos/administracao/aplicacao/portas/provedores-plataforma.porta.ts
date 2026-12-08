import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { CotacaoInformada } from '../../dominio/cotacao';
import type { Periodo } from '../../dominio/periodo';
import type { AtorPlataforma } from '../ator-plataforma';

export const PROVEDORES_PLATAFORMA = Symbol('PROVEDORES_PLATAFORMA');

/** Provedor como a plataforma vê (RF06), nunca com credenciais. */
export interface ProvedorPlataforma {
  /** Id da linha em `provedores`; `null` quando ainda não configurado. */
  id: string | null;
  codigo: string;
  nome: string;
  configurado: boolean;
  ativo: boolean;
  prioridade: number;
  credenciaisConfiguradas: boolean;
  saldo: { valorCentavos: number; moeda: string; valorBrlCentavos: number; lidoEm: Date } | null;
  /** Fora do roteamento até (retirada automática, 005); `null` quando no roteamento. */
  foraDoRoteamentoAte: Date | null;
  motivoRetirada: string | null;
  /** Taxa de entrega dos últimos dias (`TAXA_ENTREGA_DIAS` da 005). */
  taxaEntrega: { percentual: number; amostra: number; origem: string };
}

/** Indicadores de um provedor num período (RF29). */
export interface IndicadoresProvedorPlataforma {
  id: string;
  codigo: string;
  nome: string;
  tentativas: number;
  sucessos: number;
  taxaEntregaBps: number;
  tempoMedioAteCodigoSegundos: number | null;
  custo: Dinheiro;
}

/** Tentativa no detalhe do pedido (RF21): provedor e custos, nunca o código recebido. */
export interface TentativaPlataforma {
  id: string;
  ordem: number;
  provedor: string;
  status: string;
  motivoEncerramento: string | null;
  motivoFalha: string | null;
  numeroTelefone: string | null;
  operadora: string | null;
  custoCentavos: number | null;
  custoMoeda: string | null;
  cotacao: string | null;
  custoBrlCentavos: number | null;
  custoAdicionalBrlCentavos: number;
  codigoRecebido: boolean;
  codigoRecebidoEm: Date | null;
  criadoEm: Date;
  finalizadaEm: Date | null;
}

/** Tentativas de um pedido na listagem (RF21). */
export interface ResumoTentativasPedido {
  tentativas: number;
  custo: Dinheiro;
  provedorFinal: { id: string; codigo: string; nome: string } | null;
}

export interface CotacaoPlataforma {
  valor: string;
  /** `AAAA-MM-DD`. */
  referenciaEm: string;
  /** `REGISTRADA` (informada) ou `AMBIENTE` (valor inicial da configuração). */
  origem: string;
  desatualizada: boolean;
}

/** Provedores, roteamento e cotação pelos casos de uso exportados da 005. */
export interface ProvedoresPlataformaPorta {
  listar(): Promise<ProvedorPlataforma[]>;
  ativar(codigo: string, ator: AtorPlataforma): Promise<void>;
  desativar(codigo: string, ator: AtorPlataforma): Promise<void>;
  definirPrioridade(codigo: string, prioridade: number, ator: AtorPlataforma): Promise<void>;
  /** Valida pelo esquema do provedor e guarda cifrado (005); devolve a data da gravação. */
  gravarCredenciais(
    codigo: string,
    credenciais: { credencial: string; segredoWebhook?: string },
    ator: AtorPlataforma,
  ): Promise<{ atualizadoEm: Date }>;
  solicitarSaldo(codigo: string): Promise<{ solicitadoEm: Date }>;
  resumirPeriodo(periodo: Periodo): Promise<IndicadoresProvedorPlataforma[]>;
  tentativasDoPedido(pedidoId: string): Promise<TentativaPlataforma[]>;
  /** Até 100 pedidos (uma página). */
  resumirPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, ResumoTentativasPedido>>;
  cotacaoVigente(): Promise<CotacaoPlataforma>;
  registrarCotacao(cotacao: CotacaoInformada, ator: AtorPlataforma): Promise<void>;
}
