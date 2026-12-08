import { Injectable } from '@nestjs/common';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { ConsultarMembroCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/consultar-membro.caso-de-uso';
import { ConsultarSituacaoOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/consultar-situacao-organizacao.caso-de-uso';
import type { AcessoOrganizacaoPorta } from '../../aplicacao/portas/acesso-organizacao.porta';

/**
 * Situação da organização e do criador da chave pela 003 (RF09). Organização que não existe
 * mais conta como bloqueada: na dúvida, a chave não age.
 */
@Injectable()
export class AcessoOrganizacaoAdaptador implements AcessoOrganizacaoPorta {
  constructor(
    private readonly consultarSituacao: ConsultarSituacaoOrganizacaoCasoDeUso,
    private readonly consultarMembro: ConsultarMembroCasoDeUso,
  ) {}

  async organizacaoBloqueada(organizacaoId: string): Promise<boolean> {
    try {
      const { status } = await this.consultarSituacao.executar(organizacaoId);
      return status !== 'ATIVA';
    } catch (erro) {
      if (erro instanceof ErroDominio && erro.tipo === 'NAO_ENCONTRADO') return true;
      throw erro;
    }
  }

  async ehAdminAtivo(organizacaoId: string, usuarioId: string): Promise<boolean> {
    const membro = await this.consultarMembro.executar({ organizacaoId, usuarioId });
    return membro?.perfil === 'ADMIN' && membro.status === 'ATIVO';
  }
}
