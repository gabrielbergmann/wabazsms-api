import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { type AtorPlataforma, auditarPlataforma } from '../ator-plataforma';
import {
  PROVEDORES_PLATAFORMA,
  type ProvedoresPlataformaPorta,
} from '../portas/provedores-plataforma.porta';
import { provedorPorCodigo } from './obter-provedor-plataforma.caso-de-uso';

/**
 * RF09: enfileira a consulta de saldo da 005 (a resposta é 202, sem esperar o fornecedor) e
 * audita `plataforma.saldo_provedor_solicitado`.
 */
@Injectable()
export class SolicitarSaldoProvedorCasoDeUso {
  constructor(
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(entrada: {
    codigo: string;
    ator: AtorPlataforma;
  }): Promise<{ solicitadoEm: Date }> {
    const provedor = await provedorPorCodigo(this.provedores, entrada.codigo);
    const solicitado = await this.provedores.solicitarSaldo(provedor.codigo);
    await this.transacao.emTransacao(() =>
      auditarPlataforma(this.auditoria, entrada.ator, {
        acao: 'plataforma.saldo_provedor_solicitado',
        recursoTipo: 'provedor',
        recursoId: provedor.codigo,
        dados: { solicitadoEm: solicitado.solicitadoEm.toISOString() },
      }),
    );
    return solicitado;
  }
}
