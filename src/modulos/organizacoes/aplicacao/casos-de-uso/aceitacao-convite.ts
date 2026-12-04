import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Convite } from '../../dominio/convite.entidade';
import { Membro } from '../../dominio/membro.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { CONVITE_REPOSITORIO, type ConviteRepositorio } from '../portas/convite.repositorio';
import { GERADOR_TOKEN_CONVITE, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';

export interface DadosAceite {
  token: string;
  usuarioId: string;
  /** E-mail da conta que aceita (já normalizado em minúsculas). */
  email: string;
  ip?: string;
  rastreio?: string;
}

/**
 * Regras comuns do aceite (fluxos 5 e 6 da spec 003). Roda dentro da transação de quem chama:
 * convite vigente (bloqueado), mesmo e-mail, sem vínculo anterior, membro novo e auditoria.
 */
@Injectable()
export class AceitacaoConvite {
  constructor(
    @Inject(CONVITE_REPOSITORIO) private readonly convites: ConviteRepositorio,
    @Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio,
    @Inject(GERADOR_TOKEN_CONVITE) private readonly geradorToken: GeradorTokenPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  /** Convite vigente do token com o mesmo e-mail; senão `CONVITE_INVALIDO` ou `EMAIL_DIVERGENTE`. */
  async conviteValido(token: string, email: string, bloquear: boolean): Promise<Convite> {
    const convite = await this.convites.buscarPorTokenHash(this.geradorToken.hash(token), bloquear);
    if (!convite?.estaVigente(this.relogio.agora())) {
      throw OrganizacoesErros.conviteInvalido();
    }
    if (convite.email !== email.trim().toLowerCase()) {
      throw OrganizacoesErros.conviteEmailDivergente();
    }
    return convite;
  }

  async aceitar(dados: DadosAceite): Promise<{ organizacaoId: string }> {
    const convite = await this.conviteValido(dados.token, dados.email, true);
    if ((await this.membros.buscarDoUsuario(convite.organizacaoId, dados.usuarioId)) !== null) {
      throw OrganizacoesErros.conviteJaMembro();
    }
    const agora = this.relogio.agora();
    convite.aceitar(dados.usuarioId, agora);
    await this.convites.salvar(convite);
    const membro = Membro.criar({
      id: this.geradorId.gerar(),
      organizacaoId: convite.organizacaoId,
      usuarioId: dados.usuarioId,
      perfil: convite.perfil,
      agora,
    });
    await this.membros.inserir(membro);
    await this.auditoria.registrar({
      acao: 'convite.aceito',
      atorTipo: 'USUARIO',
      atorId: dados.usuarioId,
      organizacaoId: convite.organizacaoId,
      recursoTipo: 'convite',
      recursoId: convite.id,
      ...(dados.ip === undefined ? {} : { ip: dados.ip }),
      ...(dados.rastreio === undefined ? {} : { rastreio: dados.rastreio }),
      dados: { membroId: membro.id, perfil: convite.perfil },
    });
    return { organizacaoId: convite.organizacaoId };
  }
}
