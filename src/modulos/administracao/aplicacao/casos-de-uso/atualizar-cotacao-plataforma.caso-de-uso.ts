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
import { cotacaoValidada } from '../../dominio/cotacao';
import { type AtorPlataforma, auditarPlataforma } from '../ator-plataforma';
import {
  type CotacaoPlataforma,
  PROVEDORES_PLATAFORMA,
  type ProvedoresPlataformaPorta,
} from '../portas/provedores-plataforma.porta';

/**
 * RF13: valida a cotação (até 4 casas, 1 a 20, data não futura), grava pela 005 para os cálculos
 * seguintes e audita `plataforma.cotacao_atualizada` com o valor antigo e o novo.
 */
@Injectable()
export class AtualizarCotacaoPlataformaCasoDeUso {
  constructor(
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: {
    valor: string;
    referenciaEm: string;
    ator: AtorPlataforma;
  }): Promise<CotacaoPlataforma> {
    const cotacao = cotacaoValidada(entrada.valor, entrada.referenciaEm, this.relogio.agora());
    await this.transacao.emTransacao(async () => {
      const antes = await this.provedores.cotacaoVigente();
      await this.provedores.registrarCotacao(cotacao, entrada.ator);
      await auditarPlataforma(this.auditoria, entrada.ator, {
        acao: 'plataforma.cotacao_atualizada',
        recursoTipo: 'cotacao_dolar',
        recursoId: cotacao.referenciaEm,
        dados: {
          antes: { valor: antes.valor, referenciaEm: antes.referenciaEm },
          depois: { valor: cotacao.valor, referenciaEm: cotacao.referenciaEm },
        },
      });
    });
    return this.provedores.cotacaoVigente();
  }
}
