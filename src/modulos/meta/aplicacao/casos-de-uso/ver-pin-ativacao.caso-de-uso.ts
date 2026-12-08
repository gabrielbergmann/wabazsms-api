import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
} from '../portas/ativacao-waba.repositorio';
import { contextoPin } from './visoes-meta';

export const AVISO_PIN =
  'Guarde este PIN em lugar seguro. A Meta pode pedi-lo para registrar o número de novo; em alguns números ela já não exige o PIN.';

/** PIN de duas etapas da ativação, só para o Admin, com auditoria (RF22, ADR-006). */
@Injectable()
export class VerPinAtivacaoCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    ativacaoId: string;
    usuarioId: string;
    ip?: string;
    rastreio?: string;
  }): Promise<{ pin: string; aviso: string }> {
    exigirMetaHabilitada(this.opcoes);
    const ativacao = await this.ativacoes.buscarDaOrganizacao(
      entrada.organizacaoId,
      entrada.ativacaoId,
    );
    if (ativacao === null) throw MetaErros.ativacaoNaoEncontrada(entrada.ativacaoId);
    const { pinCifrado } = ativacao;
    if (pinCifrado === null) throw MetaErros.pinIndisponivel(ativacao.id);
    const pin = this.cifrador.decifrar(pinCifrado, contextoPin(ativacao.id));
    await this.auditoria.registrar({
      acao: 'meta.pin_visualizado',
      atorTipo: 'USUARIO',
      atorId: entrada.usuarioId,
      organizacaoId: entrada.organizacaoId,
      recursoTipo: 'ativacao_waba',
      recursoId: ativacao.id,
      ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
      ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
    });
    return { pin, aviso: AVISO_PIN };
  }
}
