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
import type { NivelPedidoPlataforma } from '../contratos-plataforma';
import {
  PEDIDOS_PLATAFORMA,
  type PedidosPlataformaPorta,
  type PrecoNivelPlataforma,
} from '../portas/pedidos-plataforma.porta';

export interface EntradaPrecoNivel {
  nivel: NivelPedidoPlataforma;
  /** `null` remove o preço (nível indisponível, RF12). */
  precoCentavos: number | null;
  ator: AtorPlataforma;
}

/**
 * RF11 e RF12: define (100 a 100 000 centavos) ou remove o preço de um nível pela 006, valendo só
 * para pedidos novos, e audita `plataforma.preco_nivel_definido` ou
 * `plataforma.preco_nivel_removido` com o valor antigo e o novo.
 */
@Injectable()
export class DefinirPrecoNivelPlataformaCasoDeUso {
  constructor(
    @Inject(PEDIDOS_PLATAFORMA) private readonly pedidos: PedidosPlataformaPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  executar(entrada: EntradaPrecoNivel): Promise<PrecoNivelPlataforma> {
    const novo = entrada.precoCentavos === null ? null : precoValidado(entrada.precoCentavos);
    return this.transacao.emTransacao(async () => {
      const antes = (await this.pedidos.precosNiveis()).find((p) => p.nivel === entrada.nivel);
      const gravado = await this.pedidos.definirPrecoNivel(entrada.nivel, novo, entrada.ator);
      await auditarPlataforma(this.auditoria, entrada.ator, {
        acao: novo === null ? 'plataforma.preco_nivel_removido' : 'plataforma.preco_nivel_definido',
        recursoTipo: 'preco_nivel',
        recursoId: entrada.nivel,
        dados: {
          antesCentavos: antes?.preco?.centavos.toString() ?? null,
          depoisCentavos: novo?.centavos.toString() ?? null,
        },
      });
      return gravado;
    });
  }
}
