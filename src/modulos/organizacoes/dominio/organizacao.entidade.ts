import { Documento } from '../../../compartilhado/dominio/documento.valor';
import { Telefone } from './telefone.valor';

export type StatusOrganizacao = 'ATIVA' | 'BLOQUEADA';
export type TipoDocumentoOrganizacao = 'CPF' | 'CNPJ';

export interface PropsOrganizacao {
  id: string;
  nome: string;
  documentoTipo: TipoDocumentoOrganizacao;
  documentoNumero: string;
  emailContato: string;
  telefone: string | null;
  status: StatusOrganizacao;
  /** Bloqueio pela plataforma (spec 010, RF19); nulos quando `ATIVA`. */
  bloqueadaEm: Date | null;
  bloqueioMotivo: string | null;
  criadaPorUsuarioId: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovaOrganizacao {
  id: string;
  nome: string;
  documentoTipo: TipoDocumentoOrganizacao;
  documentoNumero: string;
  emailContato: string;
  criadaPorUsuarioId: string;
  agora: Date;
}

/** Campos que o Admin edita (RF08 da spec 003); `telefone: null` apaga o telefone. */
export interface EdicaoOrganizacao {
  nome?: string;
  documento?: string;
  emailContato?: string;
  telefone?: string | null;
}

export type CampoEditavel = keyof EdicaoOrganizacao;

/** Cliente do WabazSMS: dona do saldo, dos pedidos e da equipe (núcleo da spec 002). */
export class Organizacao {
  private constructor(private readonly props: PropsOrganizacao) {}

  static criar(nova: NovaOrganizacao): Organizacao {
    return new Organizacao({
      id: nova.id,
      nome: nova.nome.trim(),
      documentoTipo: nova.documentoTipo,
      documentoNumero: nova.documentoNumero,
      emailContato: nova.emailContato,
      telefone: null,
      status: 'ATIVA',
      bloqueadaEm: null,
      bloqueioMotivo: null,
      criadaPorUsuarioId: nova.criadaPorUsuarioId,
      criadoEm: nova.agora,
      atualizadoEm: nova.agora,
    });
  }

  static reconstituir(props: PropsOrganizacao): Organizacao {
    return new Organizacao({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get nome(): string {
    return this.props.nome;
  }
  get status(): StatusOrganizacao {
    return this.props.status;
  }
  get bloqueadaEm(): Date | null {
    return this.props.bloqueadaEm;
  }
  get bloqueioMotivo(): string | null {
    return this.props.bloqueioMotivo;
  }

  /** Bloqueia pela plataforma (spec 010, RF19); devolve `false` se já estava bloqueada. */
  bloquear(motivo: string, agora: Date): boolean {
    if (this.props.status === 'BLOQUEADA') return false;
    Object.assign(this.props, {
      status: 'BLOQUEADA',
      bloqueadaEm: agora,
      bloqueioMotivo: motivo,
      atualizadoEm: agora,
    });
    return true;
  }

  /** Volta a `ATIVA` (spec 010, RF19); devolve `false` se já estava ativa. */
  desbloquear(agora: Date): boolean {
    if (this.props.status === 'ATIVA') return false;
    Object.assign(this.props, {
      status: 'ATIVA',
      bloqueadaEm: null,
      bloqueioMotivo: null,
      atualizadoEm: agora,
    });
    return true;
  }

  /**
   * Aplica só os campos enviados e devolve os nomes dos que mudaram de valor (para a auditoria).
   * Documento e telefone são validados aqui (CPF/CNPJ com dígitos; E.164 brasileiro).
   */
  editar(edicao: EdicaoOrganizacao, agora: Date): CampoEditavel[] {
    const novos: Partial<PropsOrganizacao> = {};
    if (edicao.nome !== undefined) novos.nome = edicao.nome.trim();
    if (edicao.documento !== undefined) {
      const documento = Documento.criar(edicao.documento);
      novos.documentoTipo = documento.tipo;
      novos.documentoNumero = documento.numero;
    }
    if (edicao.emailContato !== undefined) {
      novos.emailContato = edicao.emailContato.trim().toLowerCase();
    }
    if (edicao.telefone !== undefined) {
      novos.telefone = edicao.telefone === null ? null : Telefone.criar(edicao.telefone).valor;
    }

    const alterados: CampoEditavel[] = [];
    if (novos.nome !== undefined && novos.nome !== this.props.nome) alterados.push('nome');
    if (
      novos.documentoNumero !== undefined &&
      novos.documentoNumero !== this.props.documentoNumero
    ) {
      alterados.push('documento');
    }
    if (novos.emailContato !== undefined && novos.emailContato !== this.props.emailContato) {
      alterados.push('emailContato');
    }
    if (novos.telefone !== undefined && novos.telefone !== this.props.telefone) {
      alterados.push('telefone');
    }
    if (alterados.length > 0) Object.assign(this.props, novos, { atualizadoEm: agora });
    return alterados;
  }

  paraProps(): Readonly<PropsOrganizacao> {
    return { ...this.props };
  }
}
