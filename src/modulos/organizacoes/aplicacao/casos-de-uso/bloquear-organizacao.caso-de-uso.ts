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
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';
import { MudarBloqueioOrganizacao } from './mudar-bloqueio-organizacao';

/** Bloqueia a organização (spec 010, RF19) e audita `plataforma.organizacao_bloqueada`. */
@Injectable()
export class BloquearOrganizacaoCasoDeUso extends MudarBloqueioOrganizacao {
  protected readonly mudanca = 'bloquear';

  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) organizacoes: OrganizacaoRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) auditoria: RegistradorAuditoria,
    @Inject(PUBLICADOR_TEMPO_REAL) tempoReal: PublicadorTempoReal,
    @Inject(RELOGIO) relogio: Relogio,
  ) {
    super(organizacoes, transacao, auditoria, tempoReal, relogio);
  }
}
