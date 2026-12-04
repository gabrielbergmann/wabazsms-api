import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { COTACAO_REPOSITORIO, type CotacaoRepositorio } from '../portas/cotacao.repositorio';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';

export interface CotacaoVigente {
  cotacao: CotacaoDolar;
  desatualizada: boolean;
}

/** Cotação do dólar em uso (RF07, DP-20): a última registrada ou a inicial do ambiente. */
@Injectable()
export class ConsultarCotacaoVigenteCasoDeUso {
  constructor(
    @Inject(COTACAO_REPOSITORIO) private readonly cotacoes: CotacaoRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(): Promise<CotacaoVigente> {
    const registrada = await this.cotacoes.vigente();
    const cotacao =
      registrada ??
      CotacaoDolar.deTexto(
        this.opcoes.cotacaoInicial.valor,
        this.opcoes.cotacaoInicial.data,
        'AMBIENTE',
      );
    return {
      cotacao,
      desatualizada: cotacao.estaDesatualizada(this.relogio.agora(), this.opcoes.cotacaoDiasAviso),
    };
  }
}
