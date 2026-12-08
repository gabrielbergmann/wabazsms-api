import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  digitosTelefone,
  efeitoAtualizacaoConta,
  motivoRecusaNome,
  type WabaMeta,
} from '../../dominio/conta-meta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import {
  type DadosNumeroWaba,
  NUMERO_WABA_REPOSITORIO,
  type NumeroWabaRepositorio,
} from '../portas/numero-waba.repositorio';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { MarcarBmExigeReautorizacaoCasoDeUso } from './marcar-bm-exige-reautorizacao.caso-de-uso';

/** Uma alteração (`entry[].changes[]`) já lida e validada pela infraestrutura. */
export type AlteracaoWebhookMeta =
  | {
      campo: 'account_update';
      metaWabaId: string;
      evento: string;
      estadoBanimento: string | null;
    }
  | {
      campo: 'phone_number_name_update';
      metaWabaId: string;
      numeroExibicao: string;
      nomeSolicitado: string | null;
      decisao: string | null;
      motivoRecusa: string | null;
    }
  | {
      campo: 'phone_number_quality_update';
      metaWabaId: string;
      numeroExibicao: string;
      limite: string | null;
    }
  | {
      campo: 'business_capability_update';
      metaWabaId: string;
      limite: string | null;
      maxNumeros: number | null;
    }
  | { campo: 'account_alerts'; metaWabaId: string; tipoAlerta: string | null }
  | { campo: 'outro'; metaWabaId: string; nome: string };

/**
 * Processa o webhook da Meta (RF28) em todas as organizações que têm a WABA. Idempotente:
 * grava estado, não acumula. Desinstalação ou remoção marca a BM (RF11); banimento ou
 * restrição bloqueia novas ativações (a validação lê `situacaoConta`).
 */
@Injectable()
export class ProcessarWebhookMetaCasoDeUso {
  constructor(
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(NUMERO_WABA_REPOSITORIO) private readonly numeros: NumeroWabaRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly marcarReautorizacao: MarcarBmExigeReautorizacaoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProcessarWebhookMetaCasoDeUso.name);
  }

  async executar(
    alteracoes: readonly AlteracaoWebhookMeta[],
  ): Promise<{ aplicadas: number; ignoradas: number }> {
    let aplicadas = 0;
    for (const alteracao of alteracoes) {
      const wabas = await this.wabas.listarPorMetaId(alteracao.metaWabaId);
      if (wabas.length === 0 || !(await this.aplicar(alteracao, wabas))) continue;
      aplicadas += 1;
    }
    return { aplicadas, ignoradas: alteracoes.length - aplicadas };
  }

  private async aplicar(
    alteracao: AlteracaoWebhookMeta,
    wabas: readonly WabaMeta[],
  ): Promise<boolean> {
    const agora = this.relogio.agora();
    switch (alteracao.campo) {
      case 'account_update':
        return this.atualizarConta(alteracao.evento, alteracao.estadoBanimento, wabas, agora);
      case 'phone_number_name_update':
        return this.atualizarNumeros(wabas, alteracao.numeroExibicao, {
          nomeSolicitado: alteracao.nomeSolicitado,
          decisaoNome: alteracao.decisao,
          motivoRecusaNome: motivoRecusaNome(alteracao.motivoRecusa),
        });
      case 'phone_number_quality_update':
        return this.atualizarNumeros(wabas, alteracao.numeroExibicao, {
          limiteMensagens: alteracao.limite,
        });
      case 'business_capability_update':
        for (const bmId of new Set(wabas.map((waba) => waba.bmId))) {
          await this.bms.atualizar(bmId, {
            ...(alteracao.limite === null ? {} : { limiteMensagens: alteracao.limite }),
            ...(alteracao.maxNumeros === null ? {} : { maxNumeros: alteracao.maxNumeros }),
            atualizadoEm: agora,
          });
        }
        return true;
      case 'account_alerts':
        for (const waba of wabas) {
          await this.wabas.atualizar(waba.id, {
            ultimoAlertaTipo: alteracao.tipoAlerta,
            ultimoAlertaEm: agora,
            atualizadoEm: agora,
          });
        }
        return true;
      case 'outro':
        this.logger.info({ campo: alteracao.nome }, 'webhook da meta sem tratamento ignorado');
        return false;
    }
  }

  private async atualizarConta(
    evento: string,
    estadoBanimento: string | null,
    wabas: readonly WabaMeta[],
    agora: Date,
  ): Promise<boolean> {
    const efeito = efeitoAtualizacaoConta(evento, estadoBanimento);
    switch (efeito.tipo) {
      case 'REAUTORIZAR':
        for (const bmId of new Set(wabas.map((waba) => waba.bmId))) {
          await this.marcarReautorizacao.executar({ bmId, motivo: efeito.motivo });
        }
        return true;
      case 'SITUACAO':
        for (const waba of wabas) {
          await this.wabas.atualizar(waba.id, {
            situacaoConta: efeito.situacao,
            atualizadoEm: agora,
          });
        }
        return true;
      case 'NENHUM':
        this.logger.info({ evento }, 'account_update da meta sem efeito');
        return false;
    }
  }

  private async atualizarNumeros(
    wabas: readonly WabaMeta[],
    numeroExibicao: string,
    campos: Partial<DadosNumeroWaba>,
  ): Promise<boolean> {
    const digitos = digitosTelefone(numeroExibicao);
    const numeros = await this.numeros.listarDasWabas(wabas.map((waba) => waba.id));
    const alvo = numeros.filter((numero) => digitosTelefone(numero.numeroExibicao) === digitos);
    for (const numero of alvo) await this.numeros.atualizar(numero.id, campos);
    return alvo.length > 0;
  }
}
