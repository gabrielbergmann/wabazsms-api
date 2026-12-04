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
import {
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import type { EdicaoOrganizacao, PropsOrganizacao } from '../../dominio/organizacao.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';
import { type AtorOrganizacao, autoria } from './ator-organizacao';
import { publicarOrganizacaoAtualizada } from './publicar-organizacao-atualizada';

/**
 * Admin edita nome, documento, e-mail de contato e telefone (RF08 da spec 003): grava só os
 * campos enviados, audita os nomes dos campos alterados e avisa o app.
 */
@Injectable()
export class EditarOrganizacaoCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(PUBLICADOR_TEMPO_REAL) private readonly tempoReal: PublicadorTempoReal,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(entrada: {
    ator: AtorOrganizacao;
    edicao: EdicaoOrganizacao;
  }): Promise<Readonly<PropsOrganizacao>> {
    return this.transacao.emTransacao(async () => {
      const organizacao = await this.organizacoes.bloquear(entrada.ator.organizacaoId);
      if (organizacao === null) throw OrganizacoesErros.organizacaoNaoEncontrada();
      const campos = organizacao.editar(entrada.edicao, this.relogio.agora());
      if (campos.length > 0) {
        await this.organizacoes.salvar(organizacao);
        await this.auditoria.registrar({
          ...autoria(entrada.ator),
          acao: 'organizacao.editada',
          recursoTipo: 'organizacao',
          recursoId: organizacao.id,
          dados: { campos },
        });
        publicarOrganizacaoAtualizada(this.transacao, this.tempoReal, organizacao.id);
      }
      return organizacao.paraProps();
    });
  }
}
