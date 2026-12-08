import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { WabaMeta } from '../../dominio/conta-meta';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
} from '../portas/ativacao-waba.repositorio';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { META_GRAPH, type MetaGraphPorta } from '../portas/meta-graph.porta';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { contextoToken } from './visoes-meta';

export const AVISO_DESCONEXAO =
  'Para revogar o acesso por completo, remova o app do WabazSMS em Configurações do negócio > Integrações > Apps conectados, na Meta.';

/**
 * Desconecta a BM (RF13, RF14): cancela a assinatura dos webhooks de cada WABA (só quando
 * nenhuma outra organização usa a mesma WABA), apaga token, BM, WABAs e números e audita.
 * Falha da Meta no cancelamento não impede a desconexão.
 */
@Injectable()
export class DesconectarBmCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(META_GRAPH) private readonly graph: MetaGraphPorta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DesconectarBmCasoDeUso.name);
  }

  async executar(entrada: {
    organizacaoId: string;
    bmId: string;
    usuarioId: string;
    ip?: string;
    rastreio?: string;
  }): Promise<{ desconectadaEm: Date; aviso: string }> {
    exigirMetaHabilitada(this.opcoes);
    const bm = await this.bms.buscarDaOrganizacao(entrada.organizacaoId, entrada.bmId);
    if (bm === null) throw MetaErros.bmNaoEncontrada(entrada.bmId);
    await this.exigirSemAtivacao(bm.id);
    const wabas = await this.wabas.listarDaBm(bm.id);
    // O token é lido antes de apagar a BM; as assinaturas só são canceladas depois do commit,
    // para que uma recusa (ativação iniciada no meio) não deixe a BM conectada sem webhooks.
    const token = this.cifrador.decifrar(bm.tokenCifrado, contextoToken(bm.id));

    const agora = this.relogio.agora();
    await this.transacao.emTransacao(async () => {
      await this.exigirSemAtivacao(bm.id);
      await this.bms.apagar(bm.id);
      await this.auditoria.registrar({
        acao: 'meta.bm_desconectada',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'meta_bm',
        recursoId: bm.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { metaBmId: bm.metaBmId, wabas: wabas.length },
      });
      this.transacao.aposConfirmar(() => this.cancelarAssinaturas(bm.id, token, wabas));
    });
    return { desconectadaEm: agora, aviso: AVISO_DESCONEXAO };
  }

  private async exigirSemAtivacao(bmId: string): Promise<void> {
    if ((await this.ativacoes.contarEmAndamentoNaBm(bmId)) > 0) {
      throw MetaErros.bmComAtivacaoEmAndamento(bmId);
    }
  }

  /** Falha aqui só vai para o log: a BM já foi apagada e o token some com ela. */
  private async cancelarAssinaturas(
    bmId: string,
    token: string,
    wabas: readonly WabaMeta[],
  ): Promise<void> {
    for (const waba of wabas) {
      try {
        // A assinatura é do app na WABA: outra organização com a mesma WABA ainda precisa dela.
        if ((await this.wabas.listarPorMetaId(waba.metaWabaId)).length > 0) continue;
        await this.graph.cancelarAssinaturaWebhooks(token, waba.metaWabaId);
      } catch (erro) {
        this.logger.warn(
          { err: erro, bmId, wabaId: waba.id },
          'falha ao cancelar a assinatura de webhooks da waba',
        );
      }
    }
  }
}
