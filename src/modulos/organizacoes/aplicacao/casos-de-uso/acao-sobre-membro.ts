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
import type { Membro } from '../../dominio/membro.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { type AcaoSobreMembro, verificarUltimoAdmin } from '../../dominio/politica-ultimo-admin';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';
import { SESSOES_PORTA, type SessoesPorta } from '../portas/sessoes.porta';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { type AtorOrganizacao, autoria } from './ator-organizacao';
import { adminsAtivos } from './membro-visao';
import { publicarOrganizacaoAtualizada } from './publicar-organizacao-atualizada';

/** O que o caso de uso faz com o membro já carregado; devolve os dados da auditoria. */
export type AplicarAcao = (membro: Membro, agora: Date) => Promise<Record<string, unknown>>;

export interface PassosAcao {
  /** Ação para a regra do último Admin; `null` quando a ação não reduz Admins. */
  regraUltimoAdmin: AcaoSobreMembro | null;
  acaoAuditoria: string;
  aplicar: AplicarAcao;
  /** Desativar e remover encerram todas as sessões do usuário (RF-AUT-12, ADR-004). */
  encerrarSessoes: boolean;
}

/**
 * Esqueleto comum das ações sobre membros (fluxo 3 da spec 003): transação, linha da
 * organização bloqueada, regra do último Admin, auditoria na mesma transação e, depois do
 * commit, sessões encerradas e `organizacao.atualizada`.
 */
@Injectable()
export class ExecutorAcaoMembro {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
    @Inject(MEMBRO_REPOSITORIO) readonly membros: MembroRepositorio,
    @Inject(USUARIOS_PORTA) readonly usuarios: UsuariosPorta,
    @Inject(SESSOES_PORTA) private readonly sessoes: SessoesPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(PUBLICADOR_TEMPO_REAL) private readonly tempoReal: PublicadorTempoReal,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(ator: AtorOrganizacao, membroId: string, passos: PassosAcao): Promise<Membro> {
    return this.transacao.emTransacao(async () => {
      if ((await this.organizacoes.bloquear(ator.organizacaoId)) === null) {
        throw OrganizacoesErros.organizacaoNaoEncontrada();
      }
      const membro = await this.membros.buscarPorId(ator.organizacaoId, membroId);
      if (membro === null) throw OrganizacoesErros.membroNaoEncontrado();
      if (passos.regraUltimoAdmin !== null) {
        const admins = await adminsAtivos(this.membros, this.usuarios, ator.organizacaoId);
        verificarUltimoAdmin(admins, membro.id, passos.regraUltimoAdmin);
      }
      const dados = await passos.aplicar(membro, this.relogio.agora());
      await this.auditoria.registrar({
        ...autoria(ator),
        acao: passos.acaoAuditoria,
        recursoTipo: 'membro',
        recursoId: membro.id,
        dados: { usuarioId: membro.usuarioId, ...dados },
      });
      if (passos.encerrarSessoes) {
        const usuarioId = membro.usuarioId;
        this.transacao.aposConfirmar(() => this.sessoes.encerrarTodasDoUsuario(usuarioId));
      }
      publicarOrganizacaoAtualizada(this.transacao, this.tempoReal, ator.organizacaoId);
      return membro;
    });
  }
}
