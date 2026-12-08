import { Inject, Injectable } from '@nestjs/common';
import { motivoValidado } from '../../dominio/motivo';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import type { AtorPlataforma } from '../ator-plataforma';
import {
  ORGANIZACOES_PLATAFORMA,
  type OrganizacoesPlataformaPorta,
} from '../portas/organizacoes-plataforma.porta';
import {
  ObterOrganizacaoPlataformaCasoDeUso,
  type OrganizacaoPlataformaDetalhe,
} from './obter-organizacao-plataforma.caso-de-uso';

/**
 * RF19 (ADR-006): bloqueia ou desbloqueia a organização com motivo pela 003, que audita
 * `plataforma.organizacao_bloqueada`/`_desbloqueada`. A partir da resposta, as guardas da 003, da
 * 009 e a 008 recusam a organização a cada requisição; as sessões dos membros continuam e as
 * rotinas de dinheiro seguem (RF20).
 */
@Injectable()
export class AlterarBloqueioOrganizacaoCasoDeUso {
  constructor(
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
    private readonly obter: ObterOrganizacaoPlataformaCasoDeUso,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    bloquear: boolean;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<OrganizacaoPlataformaDetalhe> {
    const dados = {
      organizacaoId: entrada.organizacaoId,
      motivo: motivoValidado(entrada.motivo),
      ator: entrada.ator,
    };
    const existe = entrada.bloquear
      ? await this.organizacoes.bloquear(dados)
      : await this.organizacoes.desbloquear(dados);
    if (!existe) throw PlataformaErros.organizacaoNaoEncontrada();
    return this.obter.executar({ organizacaoId: entrada.organizacaoId });
  }
}
