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
  type ProvedorPlataforma,
  type ProvedoresPlataformaPorta,
} from '../portas/provedores-plataforma.porta';
import { provedorPorCodigo } from './obter-provedor-plataforma.caso-de-uso';

export interface EntradaAtualizarProvedor {
  codigo: string;
  ativo?: boolean;
  prioridade?: number;
  ator: AtorPlataforma;
}

/**
 * RF07: o Super Admin liga, desliga ou muda a prioridade de um provedor pelos casos de uso da 005
 * (que validam e auditam `provedores.*`) e a plataforma audita `plataforma.provedor_atualizado`
 * com os valores antes e depois, na mesma transação.
 */
@Injectable()
export class AtualizarProvedorPlataformaCasoDeUso {
  constructor(
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(entrada: EntradaAtualizarProvedor): Promise<ProvedorPlataforma> {
    const antes = await provedorPorCodigo(this.provedores, entrada.codigo);
    await this.transacao.emTransacao(async () => {
      if (entrada.prioridade !== undefined && entrada.prioridade !== antes.prioridade) {
        await this.provedores.definirPrioridade(antes.codigo, entrada.prioridade, entrada.ator);
      }
      if (entrada.ativo !== undefined && entrada.ativo !== antes.ativo) {
        if (entrada.ativo) await this.provedores.ativar(antes.codigo, entrada.ator);
        else await this.provedores.desativar(antes.codigo, entrada.ator);
      }
      await auditarPlataforma(this.auditoria, entrada.ator, {
        acao: 'plataforma.provedor_atualizado',
        recursoTipo: 'provedor',
        recursoId: antes.codigo,
        dados: {
          antes: { ativo: antes.ativo, prioridade: antes.prioridade },
          depois: {
            ativo: entrada.ativo ?? antes.ativo,
            prioridade: entrada.prioridade ?? antes.prioridade,
          },
        },
      });
    });
    return provedorPorCodigo(this.provedores, antes.codigo);
  }
}
