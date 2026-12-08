import { Inject, Injectable } from '@nestjs/common';
import type { PropsOrganizacao } from '../../dominio/organizacao.entidade';
import {
  type FiltroOrganizacoesPlataforma,
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';

export interface PaginaOrganizacoesPlataforma {
  itens: Readonly<PropsOrganizacao>[];
  total: number;
  pagina: number;
  tamanho: number;
}

/**
 * Organizações de todos os clientes para a plataforma (spec 010, RF15). O documento sai inteiro
 * daqui e é mascarado por quem expõe (RNF04).
 */
@Injectable()
export class ListarOrganizacoesPlataformaCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
  ) {}

  async executar(filtro: FiltroOrganizacoesPlataforma): Promise<PaginaOrganizacoesPlataforma> {
    const { itens, total } = await this.organizacoes.listarPlataforma(filtro);
    return {
      itens: itens.map((organizacao) => organizacao.paraProps()),
      total,
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
    };
  }
}
