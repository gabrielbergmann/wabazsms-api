import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { AtivacaoWaba } from '../../dominio/ativacao-waba.entidade';
import { motivoWabaIndisponivel } from '../../dominio/conta-meta';
import { MetaErros } from '../../dominio/meta.erros';
import { NomeExibicao } from '../../dominio/nome-exibicao';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
} from '../portas/ativacao-waba.repositorio';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import {
  NUMERO_WABA_REPOSITORIO,
  type NumeroWabaRepositorio,
} from '../portas/numero-waba.repositorio';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';

export interface EntradaPrepararAtivacao {
  organizacaoId: string;
  pedidoId: string;
  usuarioId: string;
  wabaId: string;
  nomeExibicao: string;
}

/**
 * Ponto de extensão da spec 006 (RF15): chamado na transação de criação do pedido. Valida a
 * WABA, a BM, a situação da conta, o teto de números e o nome; grava a ativação em `AGUARDANDO_NUMERO`.
 * Qualquer recusa desfaz o pedido inteiro, sem reserva.
 */
@Injectable()
export class PrepararAtivacaoWabaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(NUMERO_WABA_REPOSITORIO) private readonly numeros: NumeroWabaRepositorio,
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaPrepararAtivacao): Promise<void> {
    exigirMetaHabilitada(this.opcoes);
    const nome = NomeExibicao.criar(entrada.nomeExibicao);
    const waba = await this.wabas.buscarDaOrganizacao(entrada.organizacaoId, entrada.wabaId);
    if (waba === null) throw MetaErros.wabaNaoEncontrada(entrada.wabaId);
    const bm = await this.bms.buscarPorId(waba.bmId);
    if (bm?.status !== 'CONECTADA') throw MetaErros.bmExigeReautorizacao(waba.bmId);
    const motivo = motivoWabaIndisponivel(waba.situacaoConta);
    if (motivo !== null) throw MetaErros.wabaIndisponivel(waba.id, motivo);
    if (bm.maxNumeros !== null) {
      const usados =
        (await this.numeros.contarDaBm(bm.id)) +
        (await this.ativacoes.contarEmAndamentoForaDosNumerosNaBm(bm.id));
      if (usados >= bm.maxNumeros) throw MetaErros.bmLimiteNumeros(bm.id, bm.maxNumeros);
    }

    const ativacao = AtivacaoWaba.criar({
      id: this.geradorId.gerar(),
      organizacaoId: entrada.organizacaoId,
      pedidoId: entrada.pedidoId,
      wabaId: waba.id,
      metaWabaId: waba.metaWabaId,
      nomeExibicao: nome,
      usuarioId: entrada.usuarioId,
      agora: this.relogio.agora(),
    });
    await this.ativacoes.criar(ativacao);
    await this.auditoria.registrar({
      acao: 'meta.ativacao_iniciada',
      atorTipo: 'USUARIO',
      atorId: entrada.usuarioId,
      organizacaoId: entrada.organizacaoId,
      recursoTipo: 'ativacao_waba',
      recursoId: ativacao.id,
      dados: { pedidoId: entrada.pedidoId, wabaId: waba.id, nomeExibicao: nome.valor },
    });
  }
}
