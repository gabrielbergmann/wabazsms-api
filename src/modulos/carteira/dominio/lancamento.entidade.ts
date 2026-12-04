import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import type { ReferenciaLancamento } from './referencia-lancamento';

/** Tipos do livro-caixa (RF-CAR-01). `valor` é sempre positivo; o tipo diz o efeito. */
export const TIPOS_LANCAMENTO = [
  'CREDITO',
  'RESERVA',
  'CAPTURA',
  'LIBERACAO',
  'ESTORNO',
  'AJUSTE',
] as const;

export type TipoLancamento = (typeof TIPOS_LANCAMENTO)[number];

export const TIPOS_AUTOR = ['USUARIO', 'CHAVE_API', 'SISTEMA'] as const;

export type TipoAutor = (typeof TIPOS_AUTOR)[number];

/** Quem pediu a movimentação (usuário, chave da API pública ou o próprio sistema). */
export interface AutorLancamento {
  tipo: TipoAutor;
  id: string | null;
}

export interface PropsLancamento {
  id: string;
  carteiraId: string;
  organizacaoId: string;
  sequencia: bigint;
  tipo: TipoLancamento;
  valor: Dinheiro;
  efeitoDisponivel: Dinheiro;
  efeitoReservado: Dinheiro;
  saldoDisponivelApos: Dinheiro;
  saldoReservadoApos: Dinheiro;
  referencia: ReferenciaLancamento;
  descricao: string;
  motivo: string | null;
  autor: AutorLancamento;
  criadoEm: Date;
}

/** Efeitos de um tipo no disponível e no reservado (tabela "Efeitos por tipo" da spec 004). */
export function efeitosDoTipo(
  tipo: TipoLancamento,
  valor: Dinheiro,
  ajusteNegativo = false,
): { disponivel: Dinheiro; reservado: Dinheiro } {
  const zero = Dinheiro.zero(valor.moeda);
  switch (tipo) {
    case 'CREDITO':
    case 'ESTORNO':
      return { disponivel: valor, reservado: zero };
    case 'RESERVA':
      return { disponivel: valor.negar(), reservado: valor };
    case 'CAPTURA':
      return { disponivel: zero, reservado: valor.negar() };
    case 'LIBERACAO':
      return { disponivel: valor, reservado: valor.negar() };
    case 'AJUSTE':
      return { disponivel: ajusteNegativo ? valor.negar() : valor, reservado: zero };
  }
}

/** Lançamento imutável do livro-caixa (ADR-001 da spec 004): nunca é alterado nem apagado. */
export class Lancamento {
  private constructor(private readonly props: Readonly<PropsLancamento>) {}

  static reconstituir(props: PropsLancamento): Lancamento {
    return new Lancamento({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get tipo(): TipoLancamento {
    return this.props.tipo;
  }

  get valor(): Dinheiro {
    return this.props.valor;
  }

  get carteiraId(): string {
    return this.props.carteiraId;
  }

  paraProps(): Readonly<PropsLancamento> {
    return this.props;
  }
}
