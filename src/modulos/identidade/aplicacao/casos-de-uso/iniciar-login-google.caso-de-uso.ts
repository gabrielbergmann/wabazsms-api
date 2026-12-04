import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import { TENTATIVA_OIDC_VALIDADE_SEGUNDOS } from '../opcoes-identidade';
import { PROVEDOR_OIDC, type ProvedorOidcPorta } from '../portas/provedor-oidc.porta';
import {
  TENTATIVA_OIDC_REPOSITORIO,
  type TentativaOidcRepositorio,
} from '../portas/tentativa-oidc.repositorio';

export type InicioLoginGoogle =
  { tipo: 'DESATIVADO' } | { tipo: 'REDIRECIONAR'; url: string; idTentativa: string };

/** Começa o login com Google (RF26, RF27 da spec 002). */
@Injectable()
export class IniciarLoginGoogleCasoDeUso {
  constructor(
    @Inject(PROVEDOR_OIDC) private readonly provedor: ProvedorOidcPorta,
    @Inject(TENTATIVA_OIDC_REPOSITORIO) private readonly tentativas: TentativaOidcRepositorio,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
  ) {}

  async executar(entrada: { retorno: string }): Promise<InicioLoginGoogle> {
    if (!this.provedor.habilitado()) return { tipo: 'DESATIVADO' };
    const { url, tentativa } = await this.provedor.montarUrlAutorizacao();
    const idTentativa = this.geradorId.gerar();
    await this.tentativas.salvar(
      idTentativa,
      { ...tentativa, retorno: entrada.retorno },
      TENTATIVA_OIDC_VALIDADE_SEGUNDOS,
    );
    return { tipo: 'REDIRECIONAR', url, idTentativa };
  }
}
