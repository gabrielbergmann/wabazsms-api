import type { GerenciadorTransacao } from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import type { RegistradorAuditoria } from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import type { Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { PublicadorTempoReal } from '../../../../compartilhado/aplicacao/tempo-real.porta';
import type { Organizacao, PropsOrganizacao } from '../../dominio/organizacao.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import type { OrganizacaoRepositorio } from '../portas/organizacao.repositorio';
import { publicarOrganizacaoAtualizada } from './publicar-organizacao-atualizada';

/** Entrada comum do bloqueio e do desbloqueio pela plataforma (spec 010). */
export interface EntradaBloqueioOrganizacao {
  organizacaoId: string;
  /** Já validado por quem chama (10 a 500 caracteres). */
  motivo: string;
  autorUsuarioId: string;
  ip?: string;
  rastreio?: string;
}

export type MudancaBloqueio = 'bloquear' | 'desbloquear';

/**
 * Base do bloqueio e do desbloqueio (spec 010, RF19): linha bloqueada, muda o status, audita na
 * mesma transação e avisa o app pelo SSE. Repetir no mesmo status não muda nada. As sessões dos
 * membros continuam: as guardas recusam a organização bloqueada a cada requisição (ADR-006).
 */
export abstract class MudarBloqueioOrganizacao {
  protected abstract readonly mudanca: MudancaBloqueio;

  constructor(
    private readonly organizacoes: OrganizacaoRepositorio,
    private readonly transacao: GerenciadorTransacao,
    private readonly auditoria: RegistradorAuditoria,
    private readonly tempoReal: PublicadorTempoReal,
    private readonly relogio: Relogio,
  ) {}

  executar(entrada: EntradaBloqueioOrganizacao): Promise<Readonly<PropsOrganizacao>> {
    return this.transacao.emTransacao(async () => {
      const organizacao = await this.organizacoes.bloquear(entrada.organizacaoId);
      if (organizacao === null) throw OrganizacoesErros.organizacaoNaoEncontrada();
      const antes = organizacao.status;
      if (!this.aplicar(organizacao, entrada.motivo)) return organizacao.paraProps();
      await this.organizacoes.salvar(organizacao);
      await this.auditoria.registrar({
        acao:
          this.mudanca === 'bloquear'
            ? 'plataforma.organizacao_bloqueada'
            : 'plataforma.organizacao_desbloqueada',
        atorTipo: 'USUARIO',
        atorId: entrada.autorUsuarioId,
        organizacaoId: organizacao.id,
        recursoTipo: 'organizacao',
        recursoId: organizacao.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { motivo: entrada.motivo, antes, depois: organizacao.status },
      });
      publicarOrganizacaoAtualizada(this.transacao, this.tempoReal, organizacao.id);
      return organizacao.paraProps();
    });
  }

  private aplicar(organizacao: Organizacao, motivo: string): boolean {
    const agora = this.relogio.agora();
    return this.mudanca === 'bloquear'
      ? organizacao.bloquear(motivo, agora)
      : organizacao.desbloquear(agora);
  }
}
