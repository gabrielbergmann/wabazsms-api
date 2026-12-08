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

export interface EntradaGravarCredenciais {
  codigo: string;
  credenciais: { credencial: string; segredoWebhook?: string };
  ator: AtorPlataforma;
}

export interface CredenciaisGravadas {
  credenciaisConfiguradas: true;
  credenciaisAtualizadasEm: Date;
}

/**
 * RF08: grava as credenciais pela 005 (valida pelo esquema do provedor e cifra) e audita
 * `plataforma.credenciais_provedor_atualizadas` só com os nomes dos campos, nunca os valores.
 */
@Injectable()
export class GravarCredenciaisProvedorCasoDeUso {
  constructor(
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(entrada: EntradaGravarCredenciais): Promise<CredenciaisGravadas> {
    const provedor = await provedorPorCodigo(this.provedores, entrada.codigo);
    return this.transacao.emTransacao(async () => {
      const { atualizadoEm } = await this.provedores.gravarCredenciais(
        provedor.codigo,
        entrada.credenciais,
        entrada.ator,
      );
      await auditarPlataforma(this.auditoria, entrada.ator, {
        acao: 'plataforma.credenciais_provedor_atualizadas',
        recursoTipo: 'provedor',
        recursoId: provedor.codigo,
        dados: { campos: Object.keys(entrada.credenciais).sort() },
      });
      return { credenciaisConfiguradas: true, credenciaisAtualizadasEm: atualizadoEm };
    });
  }
}
