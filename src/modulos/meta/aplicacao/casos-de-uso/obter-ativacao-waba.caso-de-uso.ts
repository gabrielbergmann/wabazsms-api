import { Inject, Injectable } from '@nestjs/common';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
} from '../portas/ativacao-waba.repositorio';
import { type AtivacaoVisao, ativacaoVisao } from './visoes-meta';

/** Uma ativação da organização ativa, sem o PIN. */
@Injectable()
export class ObterAtivacaoWabaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
  ) {}

  async executar(entrada: { organizacaoId: string; ativacaoId: string }): Promise<AtivacaoVisao> {
    exigirMetaHabilitada(this.opcoes);
    const ativacao = await this.ativacoes.buscarDaOrganizacao(
      entrada.organizacaoId,
      entrada.ativacaoId,
    );
    if (ativacao === null) throw MetaErros.ativacaoNaoEncontrada(entrada.ativacaoId);
    return ativacaoVisao(ativacao);
  }
}
