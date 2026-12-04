import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { CarteiraErros } from '../../dominio/carteira.erros';
import { dataSaoPaulo } from '../../../../compartilhado/dominio/fuso-sao-paulo';
import { BOM_UTF8, CABECALHO_CSV_EXTRATO, linhaExtratoCsv } from '../../dominio/linha-extrato-csv';
import { OPCOES_CARTEIRA, type OpcoesCarteira } from '../opcoes-carteira';
import {
  type FiltroLancamentos,
  LANCAMENTO_REPOSITORIO,
  type LancamentoRepositorio,
} from '../portas/lancamento.repositorio';
import { type FiltroExtrato, filtroDoExtrato } from './listar-lancamentos.caso-de-uso';

/** Leitura em lotes de 1 000 (RNF06). */
export const TAMANHO_LOTE_CSV = 1000;

export interface ExtratoCsv {
  /** `extrato-AAAA-MM-DD.csv`, com o dia de hoje em São Paulo. */
  nomeArquivo: string;
  linhas: AsyncIterable<string>;
}

/**
 * RF15 e RF16: CSV do extrato com os mesmos filtros, em fluxo (sem carregar tudo em memória).
 * Confere o limite de linhas antes de começar; devolve as linhas já com `\r\n`.
 */
@Injectable()
export class ExportarExtratoCsvCasoDeUso {
  constructor(
    @Inject(LANCAMENTO_REPOSITORIO) private readonly lancamentos: LancamentoRepositorio,
    @Inject(OPCOES_CARTEIRA) private readonly opcoes: OpcoesCarteira,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: FiltroExtrato): Promise<ExtratoCsv> {
    const filtro = filtroDoExtrato(entrada);
    const total = await this.lancamentos.contar(filtro);
    if (total > this.opcoes.exportacaoMaximoLinhas) {
      throw CarteiraErros.exportacaoGrandeDemais(this.opcoes.exportacaoMaximoLinhas);
    }
    return {
      nomeArquivo: `extrato-${dataSaoPaulo(this.relogio.agora())}.csv`,
      linhas: this.linhas(filtro),
    };
  }

  private async *linhas(filtro: FiltroLancamentos): AsyncIterable<string> {
    yield `${BOM_UTF8}${CABECALHO_CSV_EXTRATO.join(';')}\r\n`;
    for await (const lote of this.lancamentos.percorrerEmLotes(filtro, TAMANHO_LOTE_CSV)) {
      yield lote.map((lancamento) => `${linhaExtratoCsv(lancamento)}\r\n`).join('');
    }
  }
}
