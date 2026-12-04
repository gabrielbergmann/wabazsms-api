import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type {
  PermissaoOrganizacao,
  PermissaoPlataforma,
} from '../../../../compartilhado/dominio/permissoes';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import type { PerfilPlataforma } from '../../dominio/usuario.entidade';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import {
  IDENTIDADE_EXTERNA_REPOSITORIO,
  type IdentidadeExternaRepositorio,
} from '../portas/identidade-externa.repositorio';
import {
  ORGANIZACOES_DO_USUARIO,
  type OrganizacaoDoUsuario,
  type OrganizacoesDoUsuarioPorta,
  type PerfilNaOrganizacao,
} from '../portas/organizacoes-do-usuario.porta';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';

/** Contrato `SessaoAtual` (`GET /v1/sessao`, RF24 da spec 002). */
export interface SessaoAtual {
  usuario: {
    id: string;
    nome: string;
    email: string;
    emailConfirmado: boolean;
    cadastroCompleto: boolean;
    doisFatoresAtivo: boolean;
    perfilPlataforma: PerfilPlataforma | null;
    temSenha: boolean;
    googleVinculado: boolean;
    /** Permissões da plataforma utilizáveis agora (RF06 da spec 003). */
    permissoesPlataforma: PermissaoPlataforma[];
  };
  organizacoes: OrganizacaoDoUsuario[];
  organizacaoAtiva: {
    id: string;
    nome: string;
    perfil: PerfilNaOrganizacao;
    /** Utilizáveis agora; vazio com a organização bloqueada (RF06 da spec 003). */
    permissoes: PermissaoOrganizacao[];
    /** O perfil tem permissões que só ficam utilizáveis com 2FA ativa e verificada. */
    exigeSegundoFator: boolean;
  } | null;
  sessao: { id: string; expiraEm: Date };
}

/**
 * Monta a `SessaoAtual` da sessão do token e corrige a organização ativa se preciso (RF25). As
 * permissões vêm do módulo organizacoes (RF06 da spec 003).
 */
@Injectable()
export class ObterSessaoAtualCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(IDENTIDADE_EXTERNA_REPOSITORIO)
    private readonly identidades: IdentidadeExternaRepositorio,
    @Inject(ORGANIZACOES_DO_USUARIO) private readonly organizacoes: OrganizacoesDoUsuarioPorta,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {}

  async executar(entrada: { tokenSessao: string }): Promise<SessaoAtual> {
    const sessao = await this.sessoes.buscarPorHash(this.geradorToken.hash(entrada.tokenSessao));
    if (sessao === null) throw IdentidadeErros.naoAutenticado();
    const usuario = await this.usuarios.buscarPorId(sessao.usuarioId);
    if (usuario === null) throw IdentidadeErros.naoAutenticado();

    const [organizacoes, ativos, googleVinculado] = await Promise.all([
      this.organizacoes.listar(usuario.id),
      this.fatores.usuariosComFatorAtivo([usuario.id]),
      this.identidades.existeParaUsuario(usuario.id, 'GOOGLE'),
    ]);

    const ativa =
      organizacoes.find((organizacao) => organizacao.id === sessao.organizacaoAtivaId) ??
      organizacoes[0] ??
      null;
    if ((ativa?.id ?? null) !== sessao.organizacaoAtivaId) {
      const agora = this.relogio.agora();
      sessao.definirOrganizacaoAtiva(ativa?.id ?? null);
      await this.sessoes.salvar(sessao, sessao.segundosRestantes(agora, this.opcoes.sessao));
    }

    const doisFatoresAtivo = ativos.has(usuario.id);
    const acesso = await this.organizacoes.acesso({
      usuarioId: usuario.id,
      organizacaoId: ativa?.id ?? null,
      perfilPlataforma: usuario.perfilPlataforma,
      doisFatoresAtivo,
      segundoFatorVerificado: sessao.segundoFatorVerificado,
    });

    return {
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        emailConfirmado: usuario.ehEmailConfirmado(),
        cadastroCompleto: usuario.estaCompleto(),
        doisFatoresAtivo,
        perfilPlataforma: usuario.perfilPlataforma,
        temSenha: usuario.temSenha(),
        googleVinculado,
        permissoesPlataforma: acesso.permissoesPlataforma,
      },
      organizacoes,
      organizacaoAtiva:
        ativa === null
          ? null
          : {
              id: ativa.id,
              nome: ativa.nome,
              perfil: ativa.perfil,
              permissoes: acesso.permissoes,
              exigeSegundoFator: acesso.exigeSegundoFator,
            },
      sessao: { id: sessao.id, expiraEm: sessao.expiraEm },
    };
  }
}
