import { Injectable } from '@nestjs/common';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { ConsultarSituacaoOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/consultar-situacao-organizacao.caso-de-uso';
import type { OrganizacaoSituacaoPorta } from '../../aplicacao/portas/organizacao-situacao.porta';

/**
 * Situação da organização pela 003. Organização que não existe mais conta como bloqueada:
 * na dúvida, a landing não é servida (RF28).
 */
@Injectable()
export class OrganizacaoSituacaoAdaptador implements OrganizacaoSituacaoPorta {
  constructor(private readonly consultarSituacao: ConsultarSituacaoOrganizacaoCasoDeUso) {}

  async estaBloqueada(organizacaoId: string): Promise<boolean> {
    try {
      const { status } = await this.consultarSituacao.executar(organizacaoId);
      return status !== 'ATIVA';
    } catch (erro) {
      if (erro instanceof ErroDominio && erro.tipo === 'NAO_ENCONTRADO') return true;
      throw erro;
    }
  }
}
