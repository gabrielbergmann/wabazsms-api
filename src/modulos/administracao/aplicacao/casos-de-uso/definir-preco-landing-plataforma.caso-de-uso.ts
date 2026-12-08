import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { precoValidado } from '../../dominio/dinheiro-plataforma';
import { type AtorPlataforma, auditarPlataforma } from '../ator-plataforma';
import type { PrazoLandingPlataforma } from '../contratos-plataforma';
import {
  LANDINGS_PLATAFORMA,
  type LandingsPlataformaPorta,
  type PrecoLandingPlataforma,
} from '../portas/landings-plataforma.porta';

/**
 * RF11: define o preço de um prazo da landing pela 008 (vale para publicações novas) e audita
 * `plataforma.preco_landing_definido` com o valor antigo e o novo.
 */
@Injectable()
export class DefinirPrecoLandingPlataformaCasoDeUso {
  constructor(
    @Inject(LANDINGS_PLATAFORMA) private readonly landings: LandingsPlataformaPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  executar(entrada: {
    prazoHoras: PrazoLandingPlataforma;
    precoCentavos: number;
    ator: AtorPlataforma;
  }): Promise<PrecoLandingPlataforma> {
    const novo = precoValidado(entrada.precoCentavos);
    return this.transacao.emTransacao(async () => {
      const antes = (await this.landings.precos()).find((p) => p.prazoHoras === entrada.prazoHoras);
      const gravado = await this.landings.definirPreco(entrada.prazoHoras, novo, entrada.ator);
      await auditarPlataforma(this.auditoria, entrada.ator, {
        acao: 'plataforma.preco_landing_definido',
        recursoTipo: 'preco_landing',
        recursoId: String(entrada.prazoHoras),
        dados: {
          antesCentavos: antes?.preco.centavos.toString() ?? null,
          depoisCentavos: novo.centavos.toString(),
        },
      });
      return gravado;
    });
  }
}
