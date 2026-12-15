import type { Dinheiro, Moeda } from '../../../../compartilhado/dominio/dinheiro';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';

/** O que o fornecedor sabe fazer, vindo da configuração do adaptador. */
export interface CapacidadesProvedor {
  suportaNovoSms: boolean;
  suportaPremium: boolean;
  recebeWebhook: boolean;
  cancelamentoMinimoSegundos: number;
  janelaMaximaSegundos: number;
  intervaloConsultaSegundos: number;
  moeda: Moeda;
  /** Custo do novo SMS em % do custo da compra (SVN: 10). */
  custoNovoSmsPercentual: number;
  /** Teto de consultas por minuto ao fornecedor (RNF04); `null` = sem teto. */
  limiteConsultasPorMinuto: number | null;
}

export interface OfertaConsultada {
  disponivel: boolean;
  quantidade: number | null;
  custo: Dinheiro;
  custoPremium: Dinheiro | null;
  /** Taxa de entrega declarada pelo fornecedor (SVN `deliverability`), em %. */
  taxaDeclarada: number | null;
}

export interface CompraNumero {
  idTentativa: string;
  premium: boolean;
  /** Teto na moeda do fornecedor (SVN: `maxPrice`). */
  custoMaximo: Dinheiro | null;
}

export interface NumeroComprado {
  referenciaExterna: string;
  /** E.164 (`+55...`). */
  numeroTelefone: string;
  operadora: string | null;
  /** Custo real da compra quando o fornecedor informa; senão vale o da oferta. */
  custo: Dinheiro | null;
}

export type EstadoConsultado =
  | { tipo: 'AGUARDANDO_CODIGO' }
  | { tipo: 'CODIGO_RECEBIDO'; codigo: string; textoSms: string | null }
  | { tipo: 'ENCERRADA_PELO_PROVEDOR' };

/**
 * `NAO_CANCELAVEL`: o fornecedor recusou de vez (ex.: limite diário da ChipSMS). Insistir não
 * adianta: a tentativa é encerrada só do nosso lado.
 */
export type ResultadoCancelamentoProvedor =
  'CANCELADA' | 'AINDA_NAO_PERMITIDO' | 'CODIGO_JA_RECEBIDO' | 'NAO_CANCELAVEL';

/**
 * Interface única com os fornecedores de números (RF01, RF-ROT-01). Nenhum status, código ou
 * nome de campo do fornecedor sai do adaptador. Falhas chegam como `ErroProvedor`.
 */
export interface ProvedorNumerosPorta {
  readonly codigo: CodigoProvedor;
  capacidades(): CapacidadesProvedor;
  consultarOferta(): Promise<OfertaConsultada>;
  comprarNumero(compra: CompraNumero): Promise<NumeroComprado>;
  consultarEstado(referenciaExterna: string): Promise<EstadoConsultado>;
  pedirNovoSms(referenciaExterna: string): Promise<void>;
  concluir(referenciaExterna: string): Promise<void>;
  cancelar(referenciaExterna: string): Promise<ResultadoCancelamentoProvedor>;
  consultarSaldo(): Promise<Dinheiro>;
}
