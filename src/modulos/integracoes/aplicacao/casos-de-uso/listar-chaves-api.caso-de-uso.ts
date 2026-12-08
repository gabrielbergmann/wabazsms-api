import { Inject, Injectable } from '@nestjs/common';
import { CHAVE_API_REPOSITORIO, type ChaveApiRepositorio } from '../portas/chave-api.repositorio';
import {
  USUARIOS_INTEGRACOES,
  type UsuariosIntegracoesPorta,
} from '../portas/usuarios-integracoes.porta';
import { type ChaveApiVisao, visaoChave } from './visoes-integracoes';

/** RF02: chaves da organização, ativas e revogadas, sem segredo nem hash. */
@Injectable()
export class ListarChavesApiCasoDeUso {
  constructor(
    @Inject(CHAVE_API_REPOSITORIO) private readonly chaves: ChaveApiRepositorio,
    @Inject(USUARIOS_INTEGRACOES) private readonly usuarios: UsuariosIntegracoesPorta,
  ) {}

  async executar(entrada: { organizacaoId: string }): Promise<ChaveApiVisao[]> {
    const chaves = await this.chaves.listar(entrada.organizacaoId);
    const nomes = await this.usuarios.nomes([
      ...new Set(chaves.map((chave) => chave.criadaPorUsuarioId)),
    ]);
    return chaves.map((chave) => visaoChave(chave, nomes));
  }
}
