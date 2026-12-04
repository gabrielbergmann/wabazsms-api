import type { PerfilMembro } from './membro.entidade';
import { OrganizacoesErros } from './organizacoes.erros';

export type StatusConvite = 'PENDENTE' | 'ACEITO' | 'CANCELADO';
/** Situação exibida: `EXPIRADO` é um `PENDENTE` vencido, calculado sem job (spec 003). */
export type SituacaoConvite = StatusConvite | 'EXPIRADO';

export interface PropsConvite {
  id: string;
  organizacaoId: string;
  email: string;
  perfil: PerfilMembro;
  status: StatusConvite;
  tokenHash: string;
  expiraEm: Date;
  envios: number;
  ultimoEnvioEm: Date;
  convidadoPorUsuarioId: string;
  aceitoPorUsuarioId: string | null;
  aceitoEm: Date | null;
  canceladoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovoConvite {
  id: string;
  organizacaoId: string;
  email: string;
  perfil: PerfilMembro;
  tokenHash: string;
  convidadoPorUsuarioId: string;
  validadeSegundos: number;
  agora: Date;
}

const somarSegundos = (data: Date, segundos: number): Date =>
  new Date(data.getTime() + segundos * 1000);

/** Convite por e-mail para entrar numa organização com um perfil (RF-ORG-03). */
export class Convite {
  private constructor(private readonly props: PropsConvite) {}

  static criar(novo: NovoConvite): Convite {
    return new Convite({
      id: novo.id,
      organizacaoId: novo.organizacaoId,
      email: novo.email.trim().toLowerCase(),
      perfil: novo.perfil,
      status: 'PENDENTE',
      tokenHash: novo.tokenHash,
      expiraEm: somarSegundos(novo.agora, novo.validadeSegundos),
      envios: 1,
      ultimoEnvioEm: novo.agora,
      convidadoPorUsuarioId: novo.convidadoPorUsuarioId,
      aceitoPorUsuarioId: null,
      aceitoEm: null,
      canceladoEm: null,
      criadoEm: novo.agora,
      atualizadoEm: novo.agora,
    });
  }

  static reconstituir(props: PropsConvite): Convite {
    return new Convite({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get organizacaoId(): string {
    return this.props.organizacaoId;
  }
  get email(): string {
    return this.props.email;
  }
  get perfil(): PerfilMembro {
    return this.props.perfil;
  }
  get envios(): number {
    return this.props.envios;
  }

  situacao(agora: Date): SituacaoConvite {
    if (this.props.status === 'PENDENTE' && this.props.expiraEm <= agora) return 'EXPIRADO';
    return this.props.status;
  }

  /** Pendente e dentro da validade: o token ainda vale. */
  estaVigente(agora: Date): boolean {
    return this.situacao(agora) === 'PENDENTE';
  }

  /**
   * RF18: token novo (o anterior deixa de valer) e validade renovada. Recusa se o último envio
   * tiver menos de `intervaloMinimoSegundos`.
   */
  reenviar(
    tokenHash: string,
    agora: Date,
    opcoes: { validadeSegundos: number; intervaloMinimoSegundos: number },
  ): void {
    if (this.props.status !== 'PENDENTE') throw OrganizacoesErros.conviteNaoPendente();
    const decorridos = (agora.getTime() - this.props.ultimoEnvioEm.getTime()) / 1000;
    if (decorridos < opcoes.intervaloMinimoSegundos) {
      throw OrganizacoesErros.conviteReenvioMuitoCedo(
        Math.ceil(opcoes.intervaloMinimoSegundos - decorridos),
      );
    }
    this.props.tokenHash = tokenHash;
    this.props.expiraEm = somarSegundos(agora, opcoes.validadeSegundos);
    this.props.envios += 1;
    this.props.ultimoEnvioEm = agora;
    this.props.atualizadoEm = agora;
  }

  /** RF19 (também usado para o pendente vencido do mesmo e-mail, fluxo 4). */
  cancelar(agora: Date): void {
    if (this.props.status !== 'PENDENTE') throw OrganizacoesErros.conviteNaoPendente();
    this.props.status = 'CANCELADO';
    this.props.canceladoEm = agora;
    this.props.atualizadoEm = agora;
  }

  /** RF22 e RF23: só convite vigente; o motivo da recusa não é revelado (RF21). */
  aceitar(usuarioId: string, agora: Date): void {
    if (!this.estaVigente(agora)) throw OrganizacoesErros.conviteInvalido();
    this.props.status = 'ACEITO';
    this.props.aceitoPorUsuarioId = usuarioId;
    this.props.aceitoEm = agora;
    this.props.atualizadoEm = agora;
  }

  paraProps(): Readonly<PropsConvite> {
    return { ...this.props };
  }
}
