import { Inject, Injectable } from '@nestjs/common';
import type { PropsOrganizacao } from '../../dominio/organizacao.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { type MembroVisao, montarVisoes } from './membro-visao';

/** Quantos membros o detalhe da plataforma traz (os mais antigos primeiro). */
export const MEMBROS_NO_DETALHE_PLATAFORMA = 100;

export interface OrganizacaoPlataformaDetalhe {
  organizacao: Readonly<PropsOrganizacao>;
  membros: MembroVisao[];
  totalMembros: number;
}

/**
 * Uma organização para a plataforma, com membros e perfis (spec 010, RF15). Inexistente:
 * `ORGANIZACAO_NAO_ENCONTRADA`.
 */
@Injectable()
export class ObterOrganizacaoPlataformaCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
    @Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
  ) {}

  async executar(entrada: { organizacaoId: string }): Promise<OrganizacaoPlataformaDetalhe> {
    const organizacao = await this.organizacoes.buscarPorId(entrada.organizacaoId);
    if (organizacao === null) throw OrganizacoesErros.organizacaoNaoEncontrada();
    const { itens, total } = await this.membros.listar({
      organizacaoId: organizacao.id,
      pagina: 1,
      tamanho: MEMBROS_NO_DETALHE_PLATAFORMA,
    });
    return {
      organizacao: organizacao.paraProps(),
      membros: await montarVisoes(itens, this.usuarios, ''),
      totalMembros: total,
    };
  }
}
