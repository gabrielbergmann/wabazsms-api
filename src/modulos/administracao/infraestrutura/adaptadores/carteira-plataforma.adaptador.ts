import { Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { AjustarSaldoCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { ListarLancamentosDaReferenciaCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/listar-lancamentos-da-referencia.caso-de-uso';
import {
  ListarLancamentosCasoDeUso,
  type PaginaExtrato,
} from '../../../carteira/aplicacao/casos-de-uso/listar-lancamentos.caso-de-uso';
import { ResumirFinanceiroPeriodoCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/resumir-financeiro-periodo.caso-de-uso';
import type { AtorPlataforma } from '../../aplicacao/ator-plataforma';
import type { Pagina } from '../../aplicacao/contratos-plataforma';
import type {
  AjusteRealizado,
  CarteiraPlataformaPorta,
  FiltroLancamentosPlataforma,
  LancamentoPlataforma,
  ResumoFinanceiroPlataforma,
  SaldoPlataforma,
} from '../../aplicacao/portas/carteira-plataforma.porta';
import type { Periodo } from '../../dominio/periodo';

type Lancamento = PaginaExtrato['itens'][number];

export function lancamentoPlataforma(lancamento: Lancamento): LancamentoPlataforma {
  const props = lancamento.paraProps();
  return {
    id: props.id,
    tipo: props.tipo,
    valor: props.valor,
    efeitoDisponivel: props.efeitoDisponivel,
    efeitoReservado: props.efeitoReservado,
    saldoDisponivelApos: props.saldoDisponivelApos,
    saldoReservadoApos: props.saldoReservadoApos,
    referencia: { ...props.referencia },
    descricao: props.descricao,
    motivo: props.motivo,
    autor: { ...props.autor },
    criadoEm: props.criadoEm,
  };
}

/** Saldo, ajuste e livro-caixa pelos casos de uso exportados da 004. */
@Injectable()
export class CarteiraPlataformaAdaptador implements CarteiraPlataformaPorta {
  constructor(
    private readonly consultarSaldo: ConsultarSaldoCasoDeUso,
    private readonly ajustarSaldo: AjustarSaldoCasoDeUso,
    private readonly listarLancamentos: ListarLancamentosCasoDeUso,
    private readonly listarDaReferencia: ListarLancamentosDaReferenciaCasoDeUso,
    private readonly resumirFinanceiro: ResumirFinanceiroPeriodoCasoDeUso,
  ) {}

  async saldo(organizacaoId: string): Promise<SaldoPlataforma> {
    const saldo = await this.consultarSaldo.executar({ organizacaoId });
    return { disponivel: saldo.saldoDisponivel, reservado: saldo.saldoReservado };
  }

  async ajustar(entrada: {
    organizacaoId: string;
    valor: Dinheiro;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<AjusteRealizado> {
    const saida = await this.ajustarSaldo.executar({
      organizacaoId: entrada.organizacaoId,
      valor: entrada.valor,
      motivo: entrada.motivo,
      autor: { tipo: 'USUARIO', id: entrada.ator.usuarioId },
      ...(entrada.ator.ip === undefined ? {} : { ip: entrada.ator.ip }),
      ...(entrada.ator.rastreio === undefined ? {} : { rastreio: entrada.ator.rastreio }),
    });
    const [lancamentoId] = saida.lancamentoIds;
    if (lancamentoId === undefined)
      throw new Error('A carteira não devolveu o lançamento do ajuste.');
    return {
      lancamentoId,
      saldoDisponivel: saida.saldoDisponivel,
      saldoReservado: saida.saldoReservado,
    };
  }

  async lancamentos(filtro: FiltroLancamentosPlataforma): Promise<Pagina<LancamentoPlataforma>> {
    const pagina = await this.listarLancamentos.executar(filtro);
    return { ...pagina, itens: pagina.itens.map(lancamentoPlataforma) };
  }

  async lancamentosDoPedido(
    organizacaoId: string,
    pedidoId: string,
  ): Promise<LancamentoPlataforma[]> {
    const lancamentos = await this.listarDaReferencia.executar({
      organizacaoId,
      referencia: { tipo: 'PEDIDO', id: pedidoId },
    });
    return lancamentos.map(lancamentoPlataforma);
  }

  resumirPeriodo(periodo: Periodo): Promise<ResumoFinanceiroPlataforma> {
    return this.resumirFinanceiro.executar(periodo);
  }
}
