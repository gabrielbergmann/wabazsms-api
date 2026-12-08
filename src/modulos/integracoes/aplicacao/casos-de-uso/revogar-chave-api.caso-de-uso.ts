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
import { prefixoExibido } from '../../dominio/chave-api.entidade';
import { CHAVE_API_REPOSITORIO, type ChaveApiRepositorio } from '../portas/chave-api.repositorio';
import {
  USUARIOS_INTEGRACOES,
  type UsuariosIntegracoesPorta,
} from '../portas/usuarios-integracoes.porta';
import {
  type ChaveApiVisao,
  chaveDaOrganizacao,
  rastreioAuditoria,
  visaoChave,
} from './visoes-integracoes';

export interface EntradaRevogarChaveApi {
  organizacaoId: string;
  chaveId: string;
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF03: revoga de vez. A guarda lê a chave do banco em toda requisição, então a recusa vale a
 * partir desta resposta. Revogar de novo devolve a chave sem nova auditoria.
 */
@Injectable()
export class RevogarChaveApiCasoDeUso {
  constructor(
    @Inject(CHAVE_API_REPOSITORIO) private readonly chaves: ChaveApiRepositorio,
    @Inject(USUARIOS_INTEGRACOES) private readonly usuarios: UsuariosIntegracoesPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaRevogarChaveApi): Promise<ChaveApiVisao> {
    const chave = await this.transacao.emTransacao(async () => {
      const atual = chaveDaOrganizacao(
        await this.chaves.bloquearPorId(entrada.chaveId),
        entrada.organizacaoId,
      );
      if (!atual.estaAtiva()) return atual;
      atual.revogar(entrada.usuarioId, this.relogio.agora());
      await this.chaves.salvar(atual);
      await this.auditoria.registrar({
        acao: 'integracoes.chave_revogada',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'chave_api',
        recursoId: atual.id,
        ...rastreioAuditoria(entrada),
        dados: { prefixo: prefixoExibido(atual.prefixo) },
      });
      return atual;
    });
    const nomes = await this.usuarios.nomes([chave.criadaPorUsuarioId]);
    return visaoChave(chave, nomes);
  }
}
