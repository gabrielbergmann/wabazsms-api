import { describe, expect, it } from '@jest/globals';
import sharp from 'sharp';
import { opcoesLandings } from '../../../../../test/falsos/landings';
import { SharpProcessadorImagem } from './sharp-processador-imagem';

// RF09 (ADR-003) com imagens geradas pelo próprio sharp, sem arquivo externo.

function criar(largura: number, altura: number) {
  return sharp({
    create: { width: largura, height: altura, channels: 3, background: '#1f6feb' },
  });
}

const processador = new SharpProcessadorImagem(
  opcoesLandings({ imagemDimensaoMaximaPixels: 4000 }),
);

async function codigoDoErro(conteudo: Buffer): Promise<string> {
  try {
    await processador.processar(conteudo);
  } catch (erro) {
    return (erro as { codigo: string }).codigo;
  }
  throw new Error('a imagem deveria ter sido recusada');
}

describe('SharpProcessadorImagem (RF09)', () => {
  it('aceita PNG pelo conteúdo (o nome ou tipo declarado não importam) e regrava em WebP', async () => {
    const png = await criar(40, 20).png().toBuffer();
    const resultado = await processador.processar(png);
    expect(resultado.largura).toBe(40);
    expect(resultado.altura).toBe(20);
    const lido = await sharp(resultado.conteudo).metadata();
    expect(lido.format).toBe('webp');
  });

  it('JPEG com EXIF e GPS sai sem nenhum metadado', async () => {
    const jpeg = await criar(30, 30)
      .jpeg()
      .withExif({
        IFD0: { Make: 'Camera', Model: 'Modelo X' },
        IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 33/1 0/1' },
      })
      .toBuffer();
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const resultado = await processador.processar(jpeg);
    const lido = await sharp(resultado.conteudo).metadata();
    expect(lido.format).toBe('webp');
    expect(lido.exif).toBeUndefined();
    expect(lido.icc).toBeUndefined();
    expect(lido.xmp).toBeUndefined();
  });

  it('aceita WebP', async () => {
    const webp = await criar(10, 10).webp().toBuffer();
    await expect(processador.processar(webp)).resolves.toMatchObject({ largura: 10, altura: 10 });
  });

  it('recusa SVG, HTML, GIF e arquivo vazio como tipo inválido', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>',
    );
    const htmlBytes = Buffer.from(
      '<!doctype html><html><body><script>alert(1)</script></body></html>',
    );
    const gif = await criar(10, 10).gif().toBuffer();
    expect(await codigoDoErro(svg)).toBe('LANDING_IMAGEM_TIPO_INVALIDO');
    expect(await codigoDoErro(htmlBytes)).toBe('LANDING_IMAGEM_TIPO_INVALIDO');
    expect(await codigoDoErro(gif)).toBe('LANDING_IMAGEM_TIPO_INVALIDO');
    expect(await codigoDoErro(Buffer.alloc(0))).toBe('LANDING_IMAGEM_TIPO_INVALIDO');
  });

  it('recusa JPEG truncado como corrompido', async () => {
    const jpeg = await criar(200, 200).jpeg().toBuffer();
    const truncado = jpeg.subarray(0, Math.floor(jpeg.length / 2));
    expect(await codigoDoErro(truncado)).toBe('LANDING_IMAGEM_CORROMPIDA');
  });

  it('recusa lado acima do máximo (4001 × 10)', async () => {
    const larga = await criar(4001, 10).png().toBuffer();
    expect(await codigoDoErro(larga)).toBe('LANDING_IMAGEM_DIMENSOES_INVALIDAS');
    const alta = await criar(10, 4001).png().toBuffer();
    expect(await codigoDoErro(alta)).toBe('LANDING_IMAGEM_DIMENSOES_INVALIDAS');
  });

  it('lado exatamente no máximo é aceito (limite de pixels do decodificador = máximo²)', async () => {
    const pequeno = new SharpProcessadorImagem(opcoesLandings({ imagemDimensaoMaximaPixels: 8 }));
    const imagem = await criar(8, 8).png().toBuffer();
    await expect(pequeno.processar(imagem)).resolves.toMatchObject({ largura: 8, altura: 8 });
  });
});
