import { Inject, Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../../aplicacao/opcoes-landings';
import type {
  ImagemProcessada,
  ProcessadorImagemPorta,
} from '../../aplicacao/portas/processador-imagem.porta';
import { LandingErros } from '../../dominio/landing.erros';

/** Formatos aceitos pelo conteúdo (nunca pela extensão ou pelo tipo declarado). */
const FORMATOS_ACEITOS: ReadonlySet<string> = new Set(['jpeg', 'png', 'webp']);

/** Qualidade da regravação em WebP (ADR-003). */
export const QUALIDADE_WEBP = 85;

/**
 * RF09 (ADR-003): o `sharp` identifica o formato pelos bytes, decodifica em modo estrito
 * (`failOn: 'warning'`), recusa acima de `IMAGEM_DIMENSAO_MAXIMA_PIXELS` em cada lado e
 * regrava em WebP sem metadados (EXIF, GPS e ICC não passam; animação vira o 1º quadro).
 */
@Injectable()
export class SharpProcessadorImagem implements ProcessadorImagemPorta {
  private readonly maximoPixels: number;

  constructor(@Inject(OPCOES_LANDINGS) opcoes: OpcoesLandings) {
    this.maximoPixels = opcoes.imagemDimensaoMaximaPixels;
  }

  async processar(conteudo: Buffer): Promise<ImagemProcessada> {
    if (conteudo.length === 0) throw LandingErros.imagemTipoInvalido();
    const imagem = sharp(conteudo, {
      failOn: 'warning',
      limitInputPixels: this.maximoPixels * this.maximoPixels,
      autoOrient: true,
      animated: false,
    });
    try {
      const { format, width, height } = await imagem.metadata();
      if (!FORMATOS_ACEITOS.has(format)) throw LandingErros.imagemTipoInvalido();
      if (width > this.maximoPixels || height > this.maximoPixels) {
        throw LandingErros.imagemDimensoesInvalidas(this.maximoPixels);
      }
      const { data, info } = await imagem
        .webp({ quality: QUALIDADE_WEBP })
        .toBuffer({ resolveWithObject: true });
      return { conteudo: data, largura: info.width, altura: info.height };
    } catch (erro) {
      throw this.traduzir(erro);
    }
  }

  /** Erro do libvips → código do contrato (a mensagem original não vai ao cliente). */
  private traduzir(erro: unknown): ErroDominio {
    if (erro instanceof ErroDominio) return erro;
    const mensagem = erro instanceof Error ? erro.message : '';
    if (/pixel limit/i.test(mensagem)) {
      return LandingErros.imagemDimensoesInvalidas(this.maximoPixels);
    }
    if (/unsupported image format|input buffer is empty/i.test(mensagem)) {
      return LandingErros.imagemTipoInvalido();
    }
    return LandingErros.imagemCorrompida();
  }
}
