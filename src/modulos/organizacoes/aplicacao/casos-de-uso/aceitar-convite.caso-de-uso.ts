import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { AceitacaoConvite } from './aceitacao-convite';

/**
 * Usuário autenticado aceita o convite do próprio e-mail (RF22, fluxo 5). Devolve a
 * organização; a identidade torna essa organização a ativa da sessão.
 */
@Injectable()
export class AceitarConviteCasoDeUso {
  constructor(
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly aceitacao: AceitacaoConvite,
  ) {}

  executar(entrada: {
    token: string;
    usuarioId: string;
    ip?: string;
    rastreio?: string;
  }): Promise<{ organizacaoId: string }> {
    return this.transacao.emTransacao(async () => {
      const [conta] = await this.usuarios.buscarPorIds([entrada.usuarioId]);
      if (conta === undefined) throw OrganizacoesErros.conviteInvalido();
      return this.aceitacao.aceitar({ ...entrada, email: conta.email });
    });
  }
}
