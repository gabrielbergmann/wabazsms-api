import { Inject, Injectable } from '@nestjs/common';
import type { PropsOrganizacao } from '../../dominio/organizacao.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';

/** Dados da organização ativa (RF-ORG-06). */
@Injectable()
export class ObterOrganizacaoCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
  ) {}

  async executar(entrada: { organizacaoId: string }): Promise<Readonly<PropsOrganizacao>> {
    const organizacao = await this.organizacoes.buscarPorId(entrada.organizacaoId);
    if (organizacao === null) throw OrganizacoesErros.organizacaoNaoEncontrada();
    return organizacao.paraProps();
  }
}
