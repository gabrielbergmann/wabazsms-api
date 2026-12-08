import { Inject, Injectable } from '@nestjs/common';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';

/**
 * Nome de cada organização entre os ids informados (spec 010: listagens da plataforma mostram a
 * organização dos pedidos). Ids inexistentes ficam de fora do mapa.
 */
@Injectable()
export class ListarNomesOrganizacoesCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
  ) {}

  async executar(ids: readonly string[]): Promise<Map<string, string>> {
    const unicos = [...new Set(ids)];
    if (unicos.length === 0) return new Map();
    const encontradas = await this.organizacoes.buscarPorIds(unicos);
    return new Map(encontradas.map((organizacao) => [organizacao.id, organizacao.nome]));
  }
}
