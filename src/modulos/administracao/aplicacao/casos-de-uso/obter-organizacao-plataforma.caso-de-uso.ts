import { Inject, Injectable } from '@nestjs/common';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import {
  CARTEIRA_PLATAFORMA,
  type CarteiraPlataformaPorta,
  type SaldoPlataforma,
} from '../portas/carteira-plataforma.porta';
import {
  INTEGRACOES_PLATAFORMA,
  type IntegracoesPlataformaPorta,
} from '../portas/integracoes-plataforma.porta';
import {
  LANDINGS_PLATAFORMA,
  type LandingsPlataformaPorta,
} from '../portas/landings-plataforma.porta';
import {
  type OrganizacaoComMembros,
  ORGANIZACOES_PLATAFORMA,
  type OrganizacoesPlataformaPorta,
} from '../portas/organizacoes-plataforma.porta';
import {
  PEDIDOS_PLATAFORMA,
  type PedidosPlataformaPorta,
} from '../portas/pedidos-plataforma.porta';

export interface OrganizacaoPlataformaDetalhe extends OrganizacaoComMembros {
  saldo: SaldoPlataforma;
  contagens: {
    pedidosEmAndamento: number;
    /** `null` com a integração com a Meta desativada. */
    bms: number | null;
    landings: number;
    chavesApiAtivas: number;
  };
}

/**
 * RF15: dados cadastrais, membros e perfis, saldo e contagens de uma organização, lidos dos
 * módulos donos. Inexistente: `PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA`.
 */
@Injectable()
export class ObterOrganizacaoPlataformaCasoDeUso {
  constructor(
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
    @Inject(CARTEIRA_PLATAFORMA) private readonly carteira: CarteiraPlataformaPorta,
    @Inject(PEDIDOS_PLATAFORMA) private readonly pedidos: PedidosPlataformaPorta,
    @Inject(LANDINGS_PLATAFORMA) private readonly landings: LandingsPlataformaPorta,
    @Inject(INTEGRACOES_PLATAFORMA) private readonly integracoes: IntegracoesPlataformaPorta,
  ) {}

  async executar(entrada: { organizacaoId: string }): Promise<OrganizacaoPlataformaDetalhe> {
    const organizacao = await this.organizacoes.obter(entrada.organizacaoId);
    if (organizacao === null) throw PlataformaErros.organizacaoNaoEncontrada();
    const id = organizacao.organizacao.id;
    const [saldo, pedidosEmAndamento, bms, landings, chavesApiAtivas] = await Promise.all([
      this.carteira.saldo(id),
      this.pedidos.contarEmAndamento(id),
      this.integracoes.contarBms(id),
      this.landings.contarDaOrganizacao(id),
      this.integracoes.contarChavesAtivas(id),
    ]);
    return {
      ...organizacao,
      saldo,
      contagens: { pedidosEmAndamento, bms, landings, chavesApiAtivas },
    };
  }
}
