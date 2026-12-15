import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Sessao } from '../../dominio/sessao.entidade';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';

export interface CriarSessaoEntrada {
  usuarioId: string;
  segundoFatorVerificado: boolean;
  organizacaoAtivaId?: string | null;
  /** Só na sessão da extensão de navegador (spec 012). */
  extensaoId?: string;
  ip: string;
  agenteUsuario: string;
}

export interface SessaoCriada {
  /** Valor do cookie (ou do Bearer da extensão); só existe na resposta HTTP. */
  token: string;
  sessao: Sessao;
}

/** Cria sessão nova (sempre token novo: sem fixação de sessão, ADR-001 da spec 002). */
@Injectable()
export class CriarSessaoCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(GERADOR_TOKEN) private readonly tokens: GeradorTokenPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {}

  async executar(entrada: CriarSessaoEntrada): Promise<SessaoCriada> {
    const agora = this.relogio.agora();
    const { token, hash } = this.tokens.gerar();
    const sessao = Sessao.criar(
      {
        id: this.geradorId.gerar(),
        hashToken: hash,
        usuarioId: entrada.usuarioId,
        organizacaoAtivaId: entrada.organizacaoAtivaId ?? null,
        segundoFatorVerificado: entrada.segundoFatorVerificado,
        ...(entrada.extensaoId === undefined ? {} : { extensaoId: entrada.extensaoId }),
        ip: entrada.ip,
        agenteUsuario: entrada.agenteUsuario.slice(0, 300),
        agora,
      },
      this.opcoes.sessao,
    );
    await this.sessoes.salvar(sessao, sessao.segundosRestantes(agora, this.opcoes.sessao));
    return { token, sessao };
  }
}
