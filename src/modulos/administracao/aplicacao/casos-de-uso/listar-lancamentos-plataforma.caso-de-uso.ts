import { Inject, Injectable } from '@nestjs/common';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import type { Pagina } from '../contratos-plataforma';
import {
  CARTEIRA_PLATAFORMA,
  type CarteiraPlataformaPorta,
  type FiltroLancamentosPlataforma,
  type LancamentoPlataforma,
} from '../portas/carteira-plataforma.porta';
import {
  ORGANIZACOES_PLATAFORMA,
  type OrganizacoesPlataformaPorta,
} from '../portas/organizacoes-plataforma.porta';

/** Extrato de uma organização com filtros de tipo e período (RF22). */
@Injectable()
export class ListarLancamentosPlataformaCasoDeUso {
  constructor(
    @Inject(CARTEIRA_PLATAFORMA) private readonly carteira: CarteiraPlataformaPorta,
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
  ) {}

  async executar(filtro: FiltroLancamentosPlataforma): Promise<Pagina<LancamentoPlataforma>> {
    if (!(await this.organizacoes.existe(filtro.organizacaoId))) {
      throw PlataformaErros.organizacaoNaoEncontrada();
    }
    return this.carteira.lancamentos(filtro);
  }
}
