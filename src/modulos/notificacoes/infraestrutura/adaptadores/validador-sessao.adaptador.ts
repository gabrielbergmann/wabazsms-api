import { Injectable } from '@nestjs/common';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { ValidarSessaoCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/validar-sessao.caso-de-uso';
import { ConsultarMembroCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/consultar-membro.caso-de-uso';
import type {
  SituacaoFluxo,
  ValidadorSessaoPorta,
} from '../../aplicacao/portas/validador-sessao.porta';

/**
 * Revalidação do SSE (RF31): sessão vigente e usuário ativo pela identidade (a mesma regra da
 * guarda), a mesma organização ativa e o membro ainda `ATIVO` nela.
 */
@Injectable()
export class ValidadorSessaoAdaptador implements ValidadorSessaoPorta {
  constructor(
    private readonly validarSessao: ValidarSessaoCasoDeUso,
    private readonly consultarMembro: ConsultarMembroCasoDeUso,
  ) {}

  async situacao(entrada: {
    tokenSessao: string;
    usuarioId: string;
    organizacaoId: string;
  }): Promise<SituacaoFluxo> {
    let organizacaoAtivaId: string | null;
    try {
      const { sessao, usuario } = await this.validarSessao.executar({
        token: entrada.tokenSessao,
        tipo: 'APP',
      });
      if (usuario.id !== entrada.usuarioId) return 'SESSAO';
      organizacaoAtivaId = sessao.organizacaoAtivaId;
    } catch (erro) {
      if (erro instanceof ErroDominio) return 'SESSAO';
      throw erro;
    }
    if (organizacaoAtivaId !== entrada.organizacaoId) return 'ORGANIZACAO_TROCADA';
    const membro = await this.consultarMembro.executar({
      organizacaoId: entrada.organizacaoId,
      usuarioId: entrada.usuarioId,
    });
    return membro?.status === 'ATIVO' ? 'VALIDA' : 'MEMBRO';
  }
}
