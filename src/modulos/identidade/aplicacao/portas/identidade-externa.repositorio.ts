export const IDENTIDADE_EXTERNA_REPOSITORIO = Symbol('IDENTIDADE_EXTERNA_REPOSITORIO');

export type ProvedorIdentidade = 'GOOGLE';

export interface IdentidadeExterna {
  id: string;
  usuarioId: string;
  provedor: ProvedorIdentidade;
  sujeito: string;
  emailNoVinculo: string;
  criadoEm: Date;
}

/** Vínculo com o Google pelo `sub` (RF-AUT-04). */
export interface IdentidadeExternaRepositorio {
  buscarPorSujeito(
    provedor: ProvedorIdentidade,
    sujeito: string,
  ): Promise<IdentidadeExterna | null>;
  existeParaUsuario(usuarioId: string, provedor: ProvedorIdentidade): Promise<boolean>;
  inserir(identidade: IdentidadeExterna): Promise<void>;
}
