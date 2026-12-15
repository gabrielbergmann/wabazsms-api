/**
 * `APP`: sessão do app, no cookie. `EXTENSAO`: só leitura, da extensão de navegador, no Bearer
 * (ADR-003 da spec 012). Um tipo nunca vale no lugar do outro.
 */
export type TipoSessao = 'APP' | 'EXTENSAO';

export interface PropsSessao {
  /** Id público (UUID v7), mostrado na lista de sessões. */
  id: string;
  /** SHA-256 do token do cookie; o token em si nunca é guardado. */
  hashToken: string;
  tipo: TipoSessao;
  /** Extensão que recebeu a sessão; `null` na sessão do app. */
  extensaoId: string | null;
  usuarioId: string;
  organizacaoAtivaId: string | null;
  segundoFatorVerificado: boolean;
  criadaEm: Date;
  ultimoUsoEm: Date;
  /** Fim absoluto (criação + duração máxima). */
  expiraEm: Date;
  ip: string;
  agenteUsuario: string;
}

export interface PrazosSessao {
  duracaoSegundos: number;
  inatividadeSegundos: number;
}

export interface NovaSessao {
  id: string;
  hashToken: string;
  usuarioId: string;
  organizacaoAtivaId: string | null;
  segundoFatorVerificado: boolean;
  /** Preenchido só na sessão da extensão; é o que define o tipo. */
  extensaoId?: string;
  ip: string;
  agenteUsuario: string;
  agora: Date;
}

/** Intervalo mínimo entre duas renovações do último uso (evita escrita no Redis a cada requisição). */
export const INTERVALO_RENOVACAO_MS = 60_000;

/** Sessão do app, guardada no Redis (ADR-001 da spec 002). */
export class Sessao {
  private constructor(private props: PropsSessao) {}

  static criar(nova: NovaSessao, prazos: PrazosSessao): Sessao {
    return new Sessao({
      id: nova.id,
      hashToken: nova.hashToken,
      tipo: nova.extensaoId === undefined ? 'APP' : 'EXTENSAO',
      extensaoId: nova.extensaoId ?? null,
      usuarioId: nova.usuarioId,
      organizacaoAtivaId: nova.organizacaoAtivaId,
      segundoFatorVerificado: nova.segundoFatorVerificado,
      criadaEm: nova.agora,
      ultimoUsoEm: nova.agora,
      expiraEm: new Date(nova.agora.getTime() + prazos.duracaoSegundos * 1000),
      ip: nova.ip,
      agenteUsuario: nova.agenteUsuario,
    });
  }

  static reconstituir(props: PropsSessao): Sessao {
    return new Sessao({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get hashToken(): string {
    return this.props.hashToken;
  }
  get tipo(): TipoSessao {
    return this.props.tipo;
  }
  get extensaoId(): string | null {
    return this.props.extensaoId;
  }
  get usuarioId(): string {
    return this.props.usuarioId;
  }
  get organizacaoAtivaId(): string | null {
    return this.props.organizacaoAtivaId;
  }
  get segundoFatorVerificado(): boolean {
    return this.props.segundoFatorVerificado;
  }
  get criadaEm(): Date {
    return this.props.criadaEm;
  }
  get ultimoUsoEm(): Date {
    return this.props.ultimoUsoEm;
  }
  get expiraEm(): Date {
    return this.props.expiraEm;
  }
  get ip(): string {
    return this.props.ip;
  }
  get agenteUsuario(): string {
    return this.props.agenteUsuario;
  }

  /** 7 dias absolutos desde a criação e 24 h sem uso (DP-22). */
  estaVigente(agora: Date, prazos: PrazosSessao): boolean {
    const limiteInatividade = this.props.ultimoUsoEm.getTime() + prazos.inatividadeSegundos * 1000;
    return agora.getTime() < this.props.expiraEm.getTime() && agora.getTime() < limiteInatividade;
  }

  /** Segundos de vida no Redis: o menor entre a inatividade e o que falta até o fim absoluto. */
  segundosRestantes(agora: Date, prazos: PrazosSessao): number {
    const ateFim = Math.floor((this.props.expiraEm.getTime() - agora.getTime()) / 1000);
    return Math.max(1, Math.min(prazos.inatividadeSegundos, ateFim));
  }

  precisaRenovar(agora: Date): boolean {
    return agora.getTime() - this.props.ultimoUsoEm.getTime() >= INTERVALO_RENOVACAO_MS;
  }

  registrarUso(agora: Date): void {
    this.props.ultimoUsoEm = agora;
  }

  definirOrganizacaoAtiva(organizacaoId: string | null): void {
    this.props.organizacaoAtivaId = organizacaoId;
  }

  paraProps(): PropsSessao {
    return { ...this.props };
  }
}
