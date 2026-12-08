import { Inject, Injectable } from '@nestjs/common';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import {
  type FiltroUsuariosPlataforma,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../portas/usuario.repositorio';
import { type UsuarioPlataforma, usuarioPlataforma } from './usuario-plataforma-visao';

export interface PaginaUsuariosPlataforma {
  itens: UsuarioPlataforma[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** Usuários de todas as organizações para a plataforma (spec 010, RF16). */
@Injectable()
export class ListarUsuariosPlataformaCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
  ) {}

  async executar(filtro: FiltroUsuariosPlataforma): Promise<PaginaUsuariosPlataforma> {
    const { itens, total } = await this.usuarios.listarPlataforma(filtro);
    const comFator = await this.fatores.usuariosComFatorAtivo(itens.map((usuario) => usuario.id));
    return {
      itens: itens.map((usuario) => usuarioPlataforma(usuario, comFator.has(usuario.id))),
      total,
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
    };
  }
}
