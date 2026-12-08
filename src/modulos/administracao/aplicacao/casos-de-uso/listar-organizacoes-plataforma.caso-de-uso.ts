import { Inject, Injectable } from '@nestjs/common';
import type { Pagina } from '../contratos-plataforma';
import {
  type FiltroOrganizacoesPlataforma,
  ORGANIZACOES_PLATAFORMA,
  type OrganizacaoPlataforma,
  type OrganizacoesPlataformaPorta,
} from '../portas/organizacoes-plataforma.porta';

/** Organizações com busca por nome, e-mail ou documento e filtro de status (RF15). */
@Injectable()
export class ListarOrganizacoesPlataformaCasoDeUso {
  constructor(
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
  ) {}

  executar(filtro: FiltroOrganizacoesPlataforma): Promise<Pagina<OrganizacaoPlataforma>> {
    return this.organizacoes.listar(filtro);
  }
}
