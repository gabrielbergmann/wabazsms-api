import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ErroDominio } from '../../dominio/erro-dominio';
import type { Cifrador } from '../../aplicacao/cifrador.porta';

const ALGORITMO = 'aes-256-gcm';
const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;
const TAMANHO_CHAVE = 32;

const falhaDecifrar = (motivo: string): ErroDominio =>
  new ErroDominio({
    codigo: 'CRIPTOGRAFIA_FALHA_DECIFRAR',
    tipo: 'INDISPONIVEL',
    mensagemUsuario:
      'Não foi possível acessar uma credencial guardada. Tente de novo; se continuar, fale com o suporte.',
    contexto: { motivo },
  });

/**
 * AES-256-GCM (RNF-05; ADR-001.12 da spec 001). Formato: `v<versao>.<iv>.<tag>.<dados>` em
 * base64url, IV aleatório de 12 bytes por cifragem e tag de autenticação de 16 bytes.
 */
export class CifradorAesGcm implements Cifrador {
  private readonly chave: Buffer;

  constructor(
    chaveMestraBase64: string,
    private readonly versao: number,
  ) {
    this.chave = Buffer.from(chaveMestraBase64, 'base64');
    if (this.chave.length !== TAMANHO_CHAVE) {
      throw new Error('A chave mestra precisa ter 32 bytes.');
    }
  }

  cifrar(texto: string, contexto?: string): string {
    const iv = randomBytes(TAMANHO_IV);
    const cifra = createCipheriv(ALGORITMO, this.chave, iv, { authTagLength: TAMANHO_TAG });
    if (contexto !== undefined) {
      cifra.setAAD(Buffer.from(contexto, 'utf8'));
    }
    const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
    const tag = cifra.getAuthTag();
    return [`v${this.versao}`, iv, tag, dados]
      .map((parte) => (typeof parte === 'string' ? parte : parte.toString('base64url')))
      .join('.');
  }

  decifrar(cifrado: string, contexto?: string): string {
    const partes = cifrado.split('.');
    const [versao, iv, tag, dados] = partes;
    if (
      partes.length !== 4 ||
      versao === undefined ||
      iv === undefined ||
      tag === undefined ||
      dados === undefined
    ) {
      throw falhaDecifrar('formato');
    }
    if (versao !== `v${this.versao}`) {
      throw falhaDecifrar('versao-da-chave');
    }
    try {
      const decifra = createDecipheriv(ALGORITMO, this.chave, Buffer.from(iv, 'base64url'), {
        authTagLength: TAMANHO_TAG,
      });
      decifra.setAuthTag(Buffer.from(tag, 'base64url'));
      if (contexto !== undefined) {
        decifra.setAAD(Buffer.from(contexto, 'utf8'));
      }
      return Buffer.concat([
        decifra.update(Buffer.from(dados, 'base64url')),
        decifra.final(),
      ]).toString('utf8');
    } catch (erro) {
      // Tag inválida: dado adulterado, chave ou contexto errados. Detalhe só para o log.
      throw falhaDecifrar(erro instanceof Error ? erro.message : 'desconhecido');
    }
  }
}
