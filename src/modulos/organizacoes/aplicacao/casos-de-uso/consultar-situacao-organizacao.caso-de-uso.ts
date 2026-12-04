import { Inject, Injectable } from '@nestjs/common';
import type { StatusOrganizacao } from '../../dominio/organizacao.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';

/** Status da organização (exportado para as specs 008, 009 e 010). */
@Injectable()
export class ConsultarSituacaoOrganizacaoCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
  ) {}

  async executar(organizacaoId: string): Promise<{ status: StatusOrganizacao }> {
    const organizacao = await this.organizacoes.buscarPorId(organizacaoId);
    if (organizacao === null) throw OrganizacoesErros.organizacaoNaoEncontrada();
    return { status: organizacao.status };
  }
}
