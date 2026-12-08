import { Inject, Injectable } from '@nestjs/common';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { type UsuarioPlataforma, usuarioPlataforma } from './usuario-plataforma-visao';

/** Um usuário para a plataforma (spec 010, RF16); inexistente: `IDENTIDADE_USUARIO_NAO_ENCONTRADO`. */
@Injectable()
export class ObterUsuarioPlataformaCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
  ) {}

  async executar(entrada: { usuarioId: string }): Promise<UsuarioPlataforma> {
    const usuario = await this.usuarios.buscarPorId(entrada.usuarioId);
    if (usuario === null) throw IdentidadeErros.usuarioNaoEncontrado();
    const comFator = await this.fatores.usuariosComFatorAtivo([usuario.id]);
    return usuarioPlataforma(usuario, comFator.has(usuario.id));
  }
}
