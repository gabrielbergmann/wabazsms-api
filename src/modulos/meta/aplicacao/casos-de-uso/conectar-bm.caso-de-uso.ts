import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { BmMeta, WabaMeta } from '../../dominio/conta-meta';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { META_GRAPH, type MetaGraphPorta, type WabaGraph } from '../portas/meta-graph.porta';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { chamarMetaNaRequisicao } from './chamada-meta';
import { type BmVisao, bmVisao, contextoToken, type WabaVisao, wabaVisao } from './visoes-meta';

export interface EntradaConectarBm {
  organizacaoId: string;
  usuarioId: string;
  codigo: string;
  metaBmId: string;
  metaWabaId: string;
  /** Número verificado no próprio Embedded Signup; entra pela sincronização (DP-11). */
  metaNumeroTelefoneId: string | null;
  ip?: string;
  rastreio?: string;
}

export interface ResultadoConexaoBm {
  bm: BmVisao;
  waba: WabaVisao;
  reautorizada: boolean;
}

/**
 * Conecta ou reautoriza a BM (RF03 a RF05, ADR-001 a 003): troca o `code` pelo token no
 * servidor, confirma o acesso lendo a WABA, assina os webhooks, grava o token cifrado e
 * enfileira a sincronização. Nada é gravado se a Meta recusar.
 */
@Injectable()
export class ConectarBmCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(META_GRAPH) private readonly graph: MetaGraphPorta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaConectarBm): Promise<ResultadoConexaoBm> {
    exigirMetaHabilitada(this.opcoes);
    const token = await chamarMetaNaRequisicao(
      'trocar-codigo',
      () => this.graph.trocarCodigoPorToken(entrada.codigo),
      () => MetaErros.codigoInvalido(),
    );
    const semAcesso = (): ReturnType<typeof MetaErros.wabaSemAcesso> =>
      MetaErros.wabaSemAcesso(entrada.metaWabaId);
    const wabaGraph = await chamarMetaNaRequisicao(
      'ler-waba',
      () => this.graph.lerWaba(token, entrada.metaWabaId),
      semAcesso,
    );
    await chamarMetaNaRequisicao(
      'assinar-webhooks',
      () => this.graph.assinarWebhooks(token, entrada.metaWabaId),
      semAcesso,
    );

    const { bm, waba, reautorizada } = await this.transacao.emTransacao(() =>
      this.gravar(entrada, token, wabaGraph),
    );
    return { bm: bmVisao(bm), waba: wabaVisao(waba, bm.status), reautorizada };
  }

  private async gravar(
    entrada: EntradaConectarBm,
    token: string,
    wabaGraph: WabaGraph,
  ): Promise<{ bm: BmMeta; waba: WabaMeta; reautorizada: boolean }> {
    const agora = this.relogio.agora();
    const existente = await this.bms.buscarPorMetaId(entrada.organizacaoId, entrada.metaBmId);
    const bmId = existente?.id ?? this.geradorId.gerar();
    const tokenCifrado = this.cifrador.cifrar(token, contextoToken(bmId));
    const bm: BmMeta =
      existente === null
        ? {
            id: bmId,
            organizacaoId: entrada.organizacaoId,
            metaBmId: entrada.metaBmId,
            nome: null,
            status: 'CONECTADA',
            tokenCifrado,
            limiteMensagens: null,
            maxNumeros: null,
            motivoReautorizacao: null,
            conectadaEm: agora,
            conectadaPorUsuarioId: entrada.usuarioId,
            reautorizadaEm: null,
            ultimaSincronizacaoEm: null,
            sincronizacaoSolicitadaEm: agora,
            erroSincronizacao: null,
            criadoEm: agora,
            atualizadoEm: agora,
          }
        : {
            ...existente,
            status: 'CONECTADA',
            tokenCifrado,
            motivoReautorizacao: null,
            reautorizadaEm: agora,
            sincronizacaoSolicitadaEm: agora,
            atualizadoEm: agora,
          };
    await this.bms.salvar(bm);

    const wabaExistente = await this.wabas.buscarPorMetaId(
      entrada.organizacaoId,
      entrada.metaWabaId,
    );
    const waba: WabaMeta = {
      ...(wabaExistente ?? {
        id: this.geradorId.gerar(),
        organizacaoId: entrada.organizacaoId,
        metaWabaId: entrada.metaWabaId,
        situacaoConta: 'NORMAL',
        ultimoAlertaTipo: null,
        ultimoAlertaEm: null,
        sincronizadaEm: null,
        criadoEm: agora,
      }),
      bmId,
      nome: wabaGraph.nome,
      saude: wabaGraph.saude,
      limiteMensagens: wabaGraph.limiteMensagens,
      webhooksAssinadosEm: agora,
      atualizadoEm: agora,
    };
    await this.wabas.salvar(waba);

    await this.auditoria.registrar({
      acao: existente === null ? 'meta.bm_conectada' : 'meta.bm_reautorizada',
      atorTipo: 'USUARIO',
      atorId: entrada.usuarioId,
      organizacaoId: entrada.organizacaoId,
      recursoTipo: 'meta_bm',
      recursoId: bmId,
      ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
      ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
      dados: {
        metaBmId: entrada.metaBmId,
        metaWabaId: entrada.metaWabaId,
        numeroNoCadastro: entrada.metaNumeroTelefoneId !== null,
      },
    });
    this.transacao.aposConfirmar(() => this.agendador.sincronizarBm(bmId));
    return { bm, waba, reautorizada: existente !== null };
  }
}
