import type { Documento } from '../../../compartilhado/dominio/documento.valor';

export type StatusUsuario = 'ATIVO' | 'BLOQUEADO';
export type PerfilPlataforma = 'SUPER_ADMIN' | 'SUPORTE';

export interface PropsUsuario {
  id: string;
  nome: string;
  email: string;
  senhaHash: string | null;
  documento: Documento | null;
  emailConfirmadoEm: Date | null;
  status: StatusUsuario;
  perfilPlataforma: PerfilPlataforma | null;
  criadoEm: Date;
  atualizadoEm: Date;
  ultimoLoginEm: Date | null;
}

export interface NovoUsuario {
  id: string;
  nome: string;
  email: string;
  senhaHash: string | null;
  documento: Documento | null;
  emailJaConfirmado: boolean;
  agora: Date;
}

/** Pessoa com conta no WabazSMS (spec 002). */
export class Usuario {
  private constructor(private props: PropsUsuario) {}

  static criar(novo: NovoUsuario): Usuario {
    return new Usuario({
      id: novo.id,
      nome: novo.nome.trim(),
      email: novo.email,
      senhaHash: novo.senhaHash,
      documento: novo.documento,
      emailConfirmadoEm: novo.emailJaConfirmado ? novo.agora : null,
      status: 'ATIVO',
      perfilPlataforma: null,
      criadoEm: novo.agora,
      atualizadoEm: novo.agora,
      ultimoLoginEm: null,
    });
  }

  static reconstituir(props: PropsUsuario): Usuario {
    return new Usuario({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get nome(): string {
    return this.props.nome;
  }
  get email(): string {
    return this.props.email;
  }
  get senhaHash(): string | null {
    return this.props.senhaHash;
  }
  get documento(): Documento | null {
    return this.props.documento;
  }
  get emailConfirmadoEm(): Date | null {
    return this.props.emailConfirmadoEm;
  }
  get status(): StatusUsuario {
    return this.props.status;
  }
  get perfilPlataforma(): PerfilPlataforma | null {
    return this.props.perfilPlataforma;
  }
  get criadoEm(): Date {
    return this.props.criadoEm;
  }
  get atualizadoEm(): Date {
    return this.props.atualizadoEm;
  }
  get ultimoLoginEm(): Date | null {
    return this.props.ultimoLoginEm;
  }

  ehEmailConfirmado(): boolean {
    return this.props.emailConfirmadoEm !== null;
  }

  temSenha(): boolean {
    return this.props.senhaHash !== null;
  }

  /** Conta completa = e-mail confirmado e documento informado (ADR-003 da spec 002). */
  estaCompleto(): boolean {
    return this.ehEmailConfirmado() && this.props.documento !== null;
  }

  podeEntrar(): boolean {
    return this.props.status === 'ATIVO';
  }

  /** Devolve `true` se a conta ficou completa agora (cria a organização inicial). */
  confirmarEmail(agora: Date): boolean {
    if (this.ehEmailConfirmado()) return false;
    this.props.emailConfirmadoEm = agora;
    this.props.atualizadoEm = agora;
    return this.estaCompleto();
  }

  /** Devolve `true` se a conta ficou completa agora. */
  completarCadastro(documento: Documento, agora: Date): boolean {
    this.props.documento = documento;
    this.props.atualizadoEm = agora;
    return this.estaCompleto();
  }

  trocarSenha(senhaHash: string, agora: Date): void {
    this.props.senhaHash = senhaHash;
    this.props.atualizadoEm = agora;
  }

  registrarLogin(agora: Date): void {
    this.props.ultimoLoginEm = agora;
  }

  definirPerfilPlataforma(perfil: PerfilPlataforma | null, agora: Date): void {
    this.props.perfilPlataforma = perfil;
    this.props.atualizadoEm = agora;
  }
}
