import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { type EscopoChaveApi, ehEscopoChaveApi } from './escopo-chave-api';
import { ListaIps } from './lista-ips.valor';

/**
 * Formato da chave (ADR-002 da spec 009): `wsms_<prefixo>_<segredo>`, prefixo de 12 hex
 * (6 bytes, não secreto) e segredo de 32 bytes em base64url (43 caracteres).
 */
const FORMATO_CHAVE = /^wsms_([0-9a-f]{12})_([A-Za-z0-9_-]{43})$/;
const FORMATO_PREFIXO = /^[0-9a-f]{12}$/;
const FORMATO_SEGREDO = /^[A-Za-z0-9_-]{43}$/;
const FORMATO_HASH = /^[0-9a-f]{64}$/;
const ROTULO = 'wsms_';

/** Último uso registrado no máximo uma vez por minuto por chave (RF11). */
export const INTERVALO_REGISTRO_USO_MS = 60_000;

export const NOME_CHAVE_MINIMO = 2;
export const NOME_CHAVE_MAXIMO = 80;

export interface ChaveLida {
  prefixo: string;
  segredo: string;
}

/** Separa prefixo e segredo; `null` se o texto não tiver o formato da chave. */
export function lerChaveApi(texto: string): ChaveLida | null {
  const partes = FORMATO_CHAVE.exec(texto);
  if (partes === null) return null;
  const [, prefixo = '', segredo = ''] = partes;
  return { prefixo, segredo };
}

/** Chave completa, mostrada uma única vez na criação (RF01). */
export function montarChaveApi(prefixo: string, segredo: string): string {
  if (!FORMATO_PREFIXO.test(prefixo) || !FORMATO_SEGREDO.test(segredo)) {
    throw new Error('prefixo ou segredo da chave de API fora do formato');
  }
  return `${ROTULO}${prefixo}_${segredo}`;
}

/** Prefixo exibido na lista (identifica a chave sem revelar o segredo). */
export const prefixoExibido = (prefixo: string): string => `${ROTULO}${prefixo}`;

export type SituacaoChaveApi = 'ATIVA' | 'REVOGADA';

export interface PropsChaveApi {
  id: string;
  organizacaoId: string;
  nome: string;
  prefixo: string;
  hashSegredo: string;
  escopos: readonly EscopoChaveApi[];
  ipsPermitidos: ListaIps;
  criadaPorUsuarioId: string;
  criadaEm: Date;
  revogadaEm: Date | null;
  revogadaPorUsuarioId: string | null;
  ultimoUsoEm: Date | null;
  ultimoUsoIp: string | null;
}

export interface NovaChaveApi {
  id: string;
  organizacaoId: string;
  nome: string;
  prefixo: string;
  hashSegredo: string;
  escopos: readonly string[];
  ipsPermitidos: readonly string[];
  criadaPorUsuarioId: string;
  agora: Date;
}

function validarEscopos(escopos: readonly string[]): EscopoChaveApi[] {
  const unicos = [...new Set(escopos)];
  const validos = unicos.filter(ehEscopoChaveApi);
  if (validos.length === 0 || validos.length !== escopos.length) {
    throw new ErroValidacao([
      { campo: 'escopos', mensagem: 'Escolha de 1 a 3 escopos diferentes para a chave.' },
    ]);
  }
  return validos;
}

/**
 * Chave de API da organização (spec 009, RF01 a RF11). Só o prefixo e o SHA-256 do segredo
 * são guardados; a comparação do hash em tempo constante fica na porta `HasherChaveApi`.
 */
export class ChaveApi {
  private constructor(private props: PropsChaveApi) {}

  static criar(nova: NovaChaveApi): ChaveApi {
    const nome = nova.nome.trim();
    if (nome.length < NOME_CHAVE_MINIMO || nome.length > NOME_CHAVE_MAXIMO) {
      throw new ErroValidacao([
        { campo: 'nome', mensagem: 'Dê à chave um nome de 2 a 80 caracteres.' },
      ]);
    }
    if (!FORMATO_PREFIXO.test(nova.prefixo) || !FORMATO_HASH.test(nova.hashSegredo)) {
      throw new Error('prefixo ou hash da chave de API fora do formato');
    }
    return new ChaveApi({
      id: nova.id,
      organizacaoId: nova.organizacaoId,
      nome,
      prefixo: nova.prefixo,
      hashSegredo: nova.hashSegredo,
      escopos: validarEscopos(nova.escopos),
      ipsPermitidos: ListaIps.criar(nova.ipsPermitidos),
      criadaPorUsuarioId: nova.criadaPorUsuarioId,
      criadaEm: nova.agora,
      revogadaEm: null,
      revogadaPorUsuarioId: null,
      ultimoUsoEm: null,
      ultimoUsoIp: null,
    });
  }

  /** Reconstrói a partir da persistência, sem revalidar. */
  static restaurar(props: PropsChaveApi): ChaveApi {
    return new ChaveApi({ ...props, escopos: [...props.escopos] });
  }

  get id(): string {
    return this.props.id;
  }

  get organizacaoId(): string {
    return this.props.organizacaoId;
  }

  get prefixo(): string {
    return this.props.prefixo;
  }

  get hashSegredo(): string {
    return this.props.hashSegredo;
  }

  get criadaPorUsuarioId(): string {
    return this.props.criadaPorUsuarioId;
  }

  get situacao(): SituacaoChaveApi {
    return this.props.revogadaEm === null ? 'ATIVA' : 'REVOGADA';
  }

  estaAtiva(): boolean {
    return this.situacao === 'ATIVA';
  }

  temEscopo(escopo: EscopoChaveApi): boolean {
    return this.props.escopos.includes(escopo);
  }

  /** Escopos exigidos pela rota que a chave não tem (vazio = autorizada). */
  escoposFaltantes(exigidos: readonly EscopoChaveApi[]): EscopoChaveApi[] {
    return exigidos.filter((escopo) => !this.temEscopo(escopo));
  }

  ipPermitido(ip: string): boolean {
    return this.props.ipsPermitidos.permite(ip);
  }

  /** Revogação é definitiva; revogar de novo não muda autor nem data. */
  revogar(usuarioId: string, agora: Date): void {
    if (!this.estaAtiva()) return;
    this.props.revogadaEm = agora;
    this.props.revogadaPorUsuarioId = usuarioId;
  }

  /** RF11: grava o uso se nunca houve ou se o último tem um minuto ou mais. */
  deveRegistrarUso(agora: Date): boolean {
    const ultimo = this.props.ultimoUsoEm;
    return ultimo === null || agora.getTime() - ultimo.getTime() >= INTERVALO_REGISTRO_USO_MS;
  }

  registrarUso(agora: Date, ip: string): void {
    this.props.ultimoUsoEm = agora;
    this.props.ultimoUsoIp = ip;
  }

  paraProps(): PropsChaveApi {
    return { ...this.props, escopos: [...this.props.escopos] };
  }
}
