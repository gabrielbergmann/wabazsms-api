import { Injectable } from '@nestjs/common';
import type { ImagemLanding as LinhaImagem } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { ImagemLandingRepositorio } from '../../aplicacao/portas/imagem-landing.repositorio';
import type { ImagemLanding, UsoImagemLanding } from '../../dominio/imagem-landing';

function imagemDaLinha(linha: LinhaImagem): ImagemLanding {
  return {
    id: linha.id,
    organizacaoId: linha.organizacaoId,
    landingId: linha.landingId,
    uso: linha.uso,
    chaveObjeto: linha.chaveObjeto,
    largura: linha.largura,
    altura: linha.altura,
    tamanhoBytes: linha.tamanhoBytes,
    criadoEm: linha.criadoEm,
  };
}

/** Imagens das landings (o objeto fica no S3; aqui só a referência e as dimensões). */
@Injectable()
export class ImagemLandingRepositorioPrisma implements ImagemLandingRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(imagem: ImagemLanding): Promise<void> {
    await this.transacao.cliente.imagemLanding.create({ data: { ...imagem } });
  }

  async buscar(landingId: string, imagemId: string): Promise<ImagemLanding | null> {
    const linha = await this.transacao.cliente.imagemLanding.findFirst({
      where: { id: imagemId, landingId },
    });
    return linha === null ? null : imagemDaLinha(linha);
  }

  listarDaLanding(landingId: string): Promise<ImagemLanding[]> {
    return this.listarDasLandings([landingId]);
  }

  async listarDasLandings(landingIds: readonly string[]): Promise<ImagemLanding[]> {
    const linhas = await this.transacao.cliente.imagemLanding.findMany({
      where: { landingId: { in: [...landingIds] } },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(imagemDaLinha);
  }

  contar(landingId: string, uso: UsoImagemLanding): Promise<number> {
    return this.transacao.cliente.imagemLanding.count({ where: { landingId, uso } });
  }

  async remover(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.transacao.cliente.imagemLanding.deleteMany({ where: { id: { in: [...ids] } } });
  }
}
