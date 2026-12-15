import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import type { Sessao, TipoSessao } from '../../dominio/sessao.entidade';
import type { Usuario } from '../../dominio/usuario.entidade';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import {
  ORGANIZACOES_DO_USUARIO,
  type OrganizacoesDoUsuarioPorta,
} from '../portas/organizacoes-do-usuario.porta';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { EncerrarSessoesDoUsuarioCasoDeUso } from './encerrar-sessoes-do-usuario.caso-de-uso';

export interface SessaoValidada {
  sessao: Sessao;
  usuario: Usuario;
  doisFatoresAtivo: boolean;
}

/**
 * Valida o token a cada requisição (guarda global): sessão do tipo esperado pela rota (RF06 da
 * spec 012: cookie só `APP`, Bearer da extensão só `EXTENSAO`), vigente, usuário ativo,
 * organização ativa resolvida (RF25) e renovação do último uso no máximo uma vez por minuto.
 * Também é a porta `ValidadorSessao` que a spec 003 usa no SSE.
 */
@Injectable()
export class ValidarSessaoCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(ORGANIZACOES_DO_USUARIO) private readonly organizacoes: OrganizacoesDoUsuarioPorta,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
    private readonly encerrarSessoes: EncerrarSessoesDoUsuarioCasoDeUso,
  ) {}

  async executar(entrada: { token: string; tipo: TipoSessao }): Promise<SessaoValidada> {
    const agora = this.relogio.agora();
    const sessao = await this.sessoes.buscarPorHash(this.geradorToken.hash(entrada.token));
    if (sessao?.tipo !== entrada.tipo) throw IdentidadeErros.naoAutenticado();
    if (!sessao.estaVigente(agora, this.opcoes.sessao)) {
      await this.sessoes.remover(sessao);
      throw IdentidadeErros.naoAutenticado();
    }

    const usuario = await this.usuarios.buscarPorId(sessao.usuarioId);
    if (usuario === null) {
      await this.encerrarSessoes.executar({ usuarioId: sessao.usuarioId });
      throw IdentidadeErros.naoAutenticado();
    }
    if (!usuario.podeEntrar()) {
      await this.encerrarSessoes.executar({ usuarioId: usuario.id });
      throw IdentidadeErros.usuarioBloqueado();
    }

    let alterada = false;
    if (sessao.organizacaoAtivaId === null) {
      const [preferida] = await this.organizacoes.listar(usuario.id);
      if (preferida !== undefined) {
        sessao.definirOrganizacaoAtiva(preferida.id);
        alterada = true;
      }
    }
    if (alterada || sessao.precisaRenovar(agora)) {
      sessao.registrarUso(agora);
      await this.sessoes.salvar(sessao, sessao.segundosRestantes(agora, this.opcoes.sessao));
    }

    const ativos = await this.fatores.usuariosComFatorAtivo([usuario.id]);
    return { sessao, usuario, doisFatoresAtivo: ativos.has(usuario.id) };
  }
}
