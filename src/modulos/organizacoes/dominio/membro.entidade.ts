import { OrganizacoesErros } from './organizacoes.erros';

export type PerfilMembro = 'ADMIN' | 'OPERADOR' | 'FINANCEIRO';
export type StatusMembro = 'ATIVO' | 'DESATIVADO';

export interface PropsMembro {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  perfil: PerfilMembro;
  status: StatusMembro;
  ultimoAcessoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovoMembro {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  perfil: PerfilMembro;
  agora: Date;
}

/** Vínculo de um usuário com uma organização, com o perfil dele nela (núcleo da spec 002). */
export class Membro {
  private constructor(private readonly props: PropsMembro) {}

  static criar(novo: NovoMembro): Membro {
    return new Membro({
      id: novo.id,
      organizacaoId: novo.organizacaoId,
      usuarioId: novo.usuarioId,
      perfil: novo.perfil,
      status: 'ATIVO',
      ultimoAcessoEm: null,
      criadoEm: novo.agora,
      atualizadoEm: novo.agora,
    });
  }

  static reconstituir(props: PropsMembro): Membro {
    return new Membro({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get organizacaoId(): string {
    return this.props.organizacaoId;
  }
  get usuarioId(): string {
    return this.props.usuarioId;
  }
  get perfil(): PerfilMembro {
    return this.props.perfil;
  }
  get status(): StatusMembro {
    return this.props.status;
  }

  ehAtivo(): boolean {
    return this.props.status === 'ATIVO';
  }

  /** Troca o perfil (RF10); devolve o anterior. */
  alterarPerfil(perfil: PerfilMembro, agora: Date): PerfilMembro {
    const anterior = this.props.perfil;
    this.props.perfil = perfil;
    this.props.atualizadoEm = agora;
    return anterior;
  }

  /** RF11: o membro perde o acesso à organização. */
  desativar(agora: Date): void {
    if (this.props.status === 'DESATIVADO') throw OrganizacoesErros.membroJaDesativado();
    this.props.status = 'DESATIVADO';
    this.props.atualizadoEm = agora;
  }

  /** RF12. */
  reativar(agora: Date): void {
    if (this.props.status === 'ATIVO') throw OrganizacoesErros.membroJaAtivo();
    this.props.status = 'ATIVO';
    this.props.atualizadoEm = agora;
  }

  /** Troca de organização ativa (RF07): guarda o último acesso. */
  registrarAcesso(agora: Date): void {
    this.props.ultimoAcessoEm = agora;
    this.props.atualizadoEm = agora;
  }

  paraProps(): Readonly<PropsMembro> {
    return { ...this.props };
  }
}
