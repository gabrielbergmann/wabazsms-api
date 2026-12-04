import { Inject, Injectable } from '@nestjs/common';
import type { PerfilMembro, StatusMembro } from '../../dominio/membro.entidade';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { type MembroVisao, montarVisoes } from './membro-visao';

export interface EntradaListarMembros {
  organizacaoId: string;
  usuarioIdAtual: string;
  pagina: number;
  tamanho: number;
  status?: StatusMembro;
  perfil?: PerfilMembro;
}

export interface PaginaMembros {
  itens: MembroVisao[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** Membros da organização ativa, paginados (RF09). */
@Injectable()
export class ListarMembrosCasoDeUso {
  constructor(
    @Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
  ) {}

  async executar(entrada: EntradaListarMembros): Promise<PaginaMembros> {
    const { itens, total } = await this.membros.listar({
      organizacaoId: entrada.organizacaoId,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
      ...(entrada.status === undefined ? {} : { status: entrada.status }),
      ...(entrada.perfil === undefined ? {} : { perfil: entrada.perfil }),
    });
    return {
      itens: await montarVisoes(itens, this.usuarios, entrada.usuarioIdAtual),
      total,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
    };
  }
}
