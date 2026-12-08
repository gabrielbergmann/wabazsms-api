import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { PublicacaoLanding as LinhaPublicacao } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { PublicacaoLandingRepositorio } from '../../aplicacao/portas/publicacao-landing.repositorio';
import { prazoLanding } from '../../dominio/prazo-landing.valor';
import type { PublicacaoLanding } from '../../dominio/publicacao-landing';

function publicacaoDaLinha(linha: LinhaPublicacao): PublicacaoLanding {
  return {
    id: linha.id,
    organizacaoId: linha.organizacaoId,
    landingId: linha.landingId,
    tipo: linha.tipo,
    prazoHoras: prazoLanding(linha.prazoHoras),
    preco: Dinheiro.deCentavos(linha.precoCentavos),
    venceEmAntes: linha.venceEmAntes,
    venceEmDepois: linha.venceEmDepois,
    cienteSemGarantiaEm: linha.cienteSemGarantiaEm,
    criadoPorUsuarioId: linha.criadoPorUsuarioId,
    criadoEm: linha.criadoEm,
  };
}

/** Publicações pagas: só inserção (o gatilho da migração recusa UPDATE e DELETE). */
@Injectable()
export class PublicacaoLandingRepositorioPrisma implements PublicacaoLandingRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(publicacao: PublicacaoLanding): Promise<void> {
    await this.transacao.cliente.publicacaoLanding.create({
      data: {
        id: publicacao.id,
        organizacaoId: publicacao.organizacaoId,
        landingId: publicacao.landingId,
        tipo: publicacao.tipo,
        prazoHoras: publicacao.prazoHoras,
        precoCentavos: publicacao.preco.centavos,
        venceEmAntes: publicacao.venceEmAntes,
        venceEmDepois: publicacao.venceEmDepois,
        cienteSemGarantiaEm: publicacao.cienteSemGarantiaEm,
        criadoPorUsuarioId: publicacao.criadoPorUsuarioId,
        criadoEm: publicacao.criadoEm,
      },
    });
  }

  async listarDaLanding(landingId: string): Promise<PublicacaoLanding[]> {
    const linhas = await this.transacao.cliente.publicacaoLanding.findMany({
      where: { landingId },
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
    });
    return linhas.map(publicacaoDaLinha);
  }

  async ultimoPublicador(landingId: string): Promise<string | null> {
    const linha = await this.transacao.cliente.publicacaoLanding.findFirst({
      where: { landingId },
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      select: { criadoPorUsuarioId: true },
    });
    return linha?.criadoPorUsuarioId ?? null;
  }
}
