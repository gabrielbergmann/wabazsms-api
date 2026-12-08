import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { prazoLanding } from '../../dominio/prazo-landing.valor';
import { type PrecoLanding, precoLandingValidado } from '../../dominio/preco-landing';
import {
  PRECO_LANDING_REPOSITORIO,
  type PrecoLandingRepositorio,
} from '../portas/preco-landing.repositorio';

export interface EntradaDefinirPrecoLanding {
  prazoHoras: number;
  /** `null` remove o preço (prazo indisponível, RF17). */
  precoCentavos: number | null;
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * ADR-005 (rota na 010): o Super Admin define ou remove o preço de um prazo. Vale só para
 * publicações novas (a publicação guarda o preço cobrado). Auditoria `landings.preco_definido`.
 */
@Injectable()
export class DefinirPrecoLandingCasoDeUso {
  constructor(
    @Inject(PRECO_LANDING_REPOSITORIO) private readonly precos: PrecoLandingRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaDefinirPrecoLanding): Promise<PrecoLanding | null> {
    const prazo = prazoLanding(entrada.prazoHoras);
    const preco = precoLandingValidado(entrada.precoCentavos);
    const novo: PrecoLanding | null =
      preco === null
        ? null
        : {
            prazoHoras: prazo,
            preco,
            atualizadoEm: this.relogio.agora(),
            atualizadoPorUsuarioId: entrada.usuarioId,
          };
    await this.transacao.emTransacao(async () => {
      const anterior = await this.precos.buscar(prazo);
      if (novo === null) await this.precos.remover(prazo);
      else await this.precos.salvar(novo);
      await this.auditoria.registrar({
        acao: 'landings.preco_definido',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        recursoTipo: 'preco_landing',
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: {
          prazoHoras: prazo,
          anteriorCentavos: anterior?.preco.centavos.toString() ?? null,
          novoCentavos: novo?.preco.centavos.toString() ?? null,
        },
      });
    });
    return novo;
  }
}
