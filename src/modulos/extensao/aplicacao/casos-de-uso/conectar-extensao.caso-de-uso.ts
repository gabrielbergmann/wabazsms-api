import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import type { AutorizacaoExtensao } from '../../dominio/autorizacao-extensao';
import { ExtensaoErros } from '../../dominio/extensao.erros';
import { OPCOES_EXTENSAO, type OpcoesExtensao } from '../opcoes-extensao';
import {
  AUTORIZACAO_EXTENSAO_REPOSITORIO,
  type AutorizacaoExtensaoRepositorio,
} from '../portas/autorizacao-extensao.repositorio';
import {
  ORGANIZACOES_EXTENSAO,
  type OrganizacoesExtensaoPorta,
} from '../portas/organizacoes-extensao.porta';
import { SEGREDOS_EXTENSAO, type SegredosExtensaoPorta } from '../portas/segredos-extensao.porta';
import { SESSOES_EXTENSAO, type SessoesExtensaoPorta } from '../portas/sessoes-extensao.porta';

export interface ConectarExtensaoEntrada {
  extensaoId: string;
  codigo: string;
  verificador: string;
  ip: string;
  agenteUsuario: string;
  rastreio: string;
}

export interface ExtensaoConectada {
  token: string;
  expiraEm: Date;
  nomeUsuario: string;
  nomeOrganizacao: string;
}

/**
 * RF03 a RF05: troca o código de autorização pelo token da extensão. O código é consumido antes
 * de qualquer conferência, então uma tentativa errada também o inutiliza.
 */
@Injectable()
export class ConectarExtensaoCasoDeUso {
  constructor(
    @Inject(AUTORIZACAO_EXTENSAO_REPOSITORIO)
    private readonly autorizacoes: AutorizacaoExtensaoRepositorio,
    @Inject(SEGREDOS_EXTENSAO) private readonly segredos: SegredosExtensaoPorta,
    @Inject(SESSOES_EXTENSAO) private readonly sessoes: SessoesExtensaoPorta,
    @Inject(ORGANIZACOES_EXTENSAO) private readonly organizacoes: OrganizacoesExtensaoPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_EXTENSAO) private readonly opcoes: OpcoesExtensao,
  ) {}

  async executar(entrada: ConectarExtensaoEntrada): Promise<ExtensaoConectada> {
    const autorizacao = await this.consumirAutorizacao(entrada);
    const { usuarioId, organizacaoId, extensaoId } = autorizacao;
    if (!(await this.organizacoes.podeLerPedidos(autorizacao))) {
      throw ExtensaoErros.autorizacaoInvalida('SEM_PERMISSAO');
    }
    const nomeOrganizacao = await this.organizacoes.nome(organizacaoId);

    return this.transacao.emTransacao(async () => {
      const sessao = await this.sessoes.abrir({
        usuarioId,
        sessaoAutorizadoraId: autorizacao.sessaoId,
        organizacaoId,
        extensaoId,
        ip: entrada.ip,
        agenteUsuario: entrada.agenteUsuario,
      });
      if (sessao === null) throw ExtensaoErros.autorizacaoInvalida('SESSAO_ENCERRADA');
      await this.auditoria.registrar({
        acao: 'extensao.conectada',
        atorTipo: 'USUARIO',
        atorId: usuarioId,
        organizacaoId,
        recursoTipo: 'sessao',
        recursoId: sessao.sessaoId,
        ip: entrada.ip,
        rastreio: entrada.rastreio,
        dados: { extensaoId },
      });
      return {
        token: sessao.token,
        expiraEm: sessao.expiraEm,
        nomeUsuario: sessao.nomeUsuario,
        nomeOrganizacao,
      };
    });
  }

  private async consumirAutorizacao(
    entrada: ConectarExtensaoEntrada,
  ): Promise<AutorizacaoExtensao> {
    const autorizacao = await this.autorizacoes.consumir(this.segredos.hash(entrada.codigo));
    if (autorizacao === null) throw ExtensaoErros.autorizacaoInvalida('CODIGO_DESCONHECIDO');
    // A lista é conferida de novo: a extensão pode ter saído dela depois da autorização.
    if (
      autorizacao.extensaoId !== entrada.extensaoId ||
      !this.opcoes.idsAceitos.includes(autorizacao.extensaoId)
    ) {
      throw ExtensaoErros.autorizacaoInvalida('EXTENSAO_DIFERENTE');
    }
    if (!this.segredos.verificadorConfere(entrada.verificador, autorizacao.desafio)) {
      throw ExtensaoErros.autorizacaoInvalida('VERIFICADOR_INCORRETO');
    }
    return autorizacao;
  }
}
