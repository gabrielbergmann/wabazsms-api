import { LandingErros } from './landing.erros';

export const SLUG_TAMANHO_MINIMO = 3;
export const SLUG_TAMANHO_MAXIMO = 40;

/** 3 a 40 caracteres, minúsculas, dígitos e hífen, sem hífen nas pontas (RF04). */
const PADRAO_SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Lista fechada de slugs reservados (spec 008, Contratos). */
export const SLUGS_RESERVADOS: ReadonlySet<string> = new Set([
  'www',
  'api',
  'app',
  'admin',
  'painel',
  'lp',
  'sms',
  'mail',
  'email',
  'smtp',
  'ftp',
  'cdn',
  'static',
  'assets',
  'status',
  'suporte',
  'ajuda',
  'docs',
  'blog',
  'cronn',
  'wabaz',
  'wabazsms',
  'meta',
  'facebook',
  'instagram',
  'whatsapp',
  'google',
  'login',
  'conta',
  'pagamento',
  'pix',
  'banco',
]);

/** Por que um slug não pode ser usado: fora do padrão, reservado ou já em uso. */
export type MotivoSlugIndisponivel = 'INVALIDO' | 'RESERVADO' | 'EM_USO';

/** Base usada quando o nome não rende um slug com o tamanho mínimo. */
const BASE_PADRAO = 'empresa';

/**
 * Endereço da landing: `<slug>.<LANDING_DOMINIO_BASE>` (RF01, RF04). Um único rótulo de DNS
 * em minúsculas; `xn--` (punycode) é recusado para não imitar outro domínio.
 */
export class SlugLanding {
  private constructor(readonly valor: string) {}

  /** `null` quando o texto segue o padrão e não é reservado; senão, o motivo. */
  static motivoRecusa(texto: string): Exclude<MotivoSlugIndisponivel, 'EM_USO'> | null {
    if (!PADRAO_SLUG.test(texto) || texto.startsWith('xn--')) return 'INVALIDO';
    if (SLUGS_RESERVADOS.has(texto)) return 'RESERVADO';
    return null;
  }

  /** Valida o slug informado pelo cliente: `LANDING_SLUG_INVALIDO` ou `INDISPONIVEL` (reservado). */
  static criar(texto: string): SlugLanding {
    const motivo = SlugLanding.motivoRecusa(texto);
    if (motivo === 'INVALIDO') throw LandingErros.slugInvalido();
    if (motivo === 'RESERVADO') throw LandingErros.slugIndisponivel(true);
    return new SlugLanding(texto);
  }

  /** Slug lido do banco (já validado na gravação). */
  static reconstituir(texto: string): SlugLanding {
    return new SlugLanding(texto);
  }

  /**
   * Base derivada do nome da empresa (RF01), como no protótipo: sem acento, minúsculas, o que
   * não for letra ou dígito vira um hífen só (logo nunca há `xn--`). Curta demais vira
   * `empresa-<base>`.
   */
  static baseDoNome(nome: string): string {
    const base = nome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, SLUG_TAMANHO_MAXIMO)
      .replace(/-+$/, '');
    if (base.length >= SLUG_TAMANHO_MINIMO) return base;
    return base === '' ? BASE_PADRAO : `${BASE_PADRAO}-${base}`;
  }

  /**
   * Candidato `n` a partir da base: `n = 1` é a própria base; os seguintes ganham o sufixo
   * numérico `-n`, cortando a base para caber em 40 caracteres. Candidato reservado ganha
   * sufixo também (ex.: `admin` → `admin-2`).
   */
  static candidato(base: string, n: number): SlugLanding {
    if (n === 1 && SlugLanding.motivoRecusa(base) === null) return new SlugLanding(base);
    const sufixo = `-${String(Math.max(n, 2))}`;
    const corte = base.slice(0, SLUG_TAMANHO_MAXIMO - sufixo.length).replace(/-+$/, '');
    return SlugLanding.criar(`${corte}${sufixo}`);
  }
}
