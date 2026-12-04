import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { Totp } from '../../dominio/totp';
import {
  CODIGO_RECUPERACAO_REPOSITORIO,
  type CodigoRecuperacaoRepositorio,
} from '../portas/codigo-recuperacao.repositorio';
import {
  EMAIL_TRANSACIONAL,
  type EmailTransacionalPorta,
} from '../portas/email-transacional.porta';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { HASHER_SENHA, type HasherSenhaPorta } from '../portas/hasher-senha.porta';
import { HMAC_PORTA, type HmacPorta } from '../portas/hmac.porta';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { passoTotpAceito } from './conferir-codigo-dois-fatores.caso-de-uso';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';
import { gerarCodigosRecuperacao } from './novos-codigos-recuperacao';

export interface AtivarDoisFatoresEntrada {
  usuarioId: string;
  sessaoIdAtual: string;
  codigo: string;
  ip: string;
  agenteUsuario: string;
}

export interface DoisFatoresAtivado {
  codigosRecuperacao: string[];
  /** Sessão nova, já verificada (troca de privilégio sem fixação, ADR-001 da spec 002). */
  tokenSessao: string;
}

/** Ativa a 2FA com o primeiro código TOTP (RF33 da spec 002). */
@Injectable()
export class AtivarDoisFatoresCasoDeUso {
  private readonly totp: Totp;

  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(CODIGO_RECUPERACAO_REPOSITORIO)
    private readonly codigos: CodigoRecuperacaoRepositorio,
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(HASHER_SENHA) private readonly hasher: HasherSenhaPorta,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(EMAIL_TRANSACIONAL) private readonly emails: EmailTransacionalPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(HMAC_PORTA) hmac: HmacPorta,
    private readonly criarSessao: CriarSessaoCasoDeUso,
  ) {
    this.totp = new Totp(hmac);
  }

  async executar(entrada: AtivarDoisFatoresEntrada): Promise<DoisFatoresAtivado> {
    const usuario = await this.usuarios.buscarPorId(entrada.usuarioId);
    if (usuario === null) throw IdentidadeErros.naoAutenticado();

    const codigos = await gerarCodigosRecuperacao({
      geradorToken: this.geradorToken,
      hasher: this.hasher,
      geradorId: this.geradorId,
    });

    await this.transacao.emTransacao(async () => {
      const fator = await this.fatores.buscarPorUsuarioComBloqueio(usuario.id);
      if (fator === null) throw IdentidadeErros.segundoFatorSemConfiguracao();
      if (fator.ativadoEm !== null) throw IdentidadeErros.segundoFatorJaAtivo();
      const agora = this.relogio.agora();
      const passo = passoTotpAceito(
        { cifrador: this.cifrador, totp: this.totp },
        fator,
        entrada.codigo,
        agora,
      );
      if (passo === null) throw IdentidadeErros.codigoDoisFatoresInvalido();

      await this.fatores.salvar({
        ...fator,
        ativadoEm: agora,
        ultimoPassoUsado: passo,
        atualizadoEm: agora,
      });
      await this.codigos.substituir(usuario.id, codigos.guardar, agora);
      await this.auditoria.registrar({
        acao: 'usuario.dois_fatores_ativado',
        atorTipo: 'USUARIO',
        atorId: usuario.id,
        recursoTipo: 'usuario',
        recursoId: usuario.id,
        ip: entrada.ip,
      });
    });

    const anteriores = await this.sessoes.listarDoUsuario(usuario.id);
    const atual = anteriores.find((sessao) => sessao.id === entrada.sessaoIdAtual);
    await this.sessoes.removerTodasDoUsuario(usuario.id);
    const { token } = await this.criarSessao.executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: true,
      organizacaoAtivaId: atual?.organizacaoAtivaId ?? null,
      ip: entrada.ip,
      agenteUsuario: entrada.agenteUsuario,
    });

    await this.emails.enfileirar({
      modelo: 'DOIS_FATORES_ALTERADO',
      para: usuario.email,
      idAssunto: this.geradorId.gerar(),
      nome: usuario.nome,
      acao: 'ATIVADA',
    });
    return { codigosRecuperacao: codigos.textos, tokenSessao: token };
  }
}
