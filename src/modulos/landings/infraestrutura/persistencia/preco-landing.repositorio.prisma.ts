import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { PrecoLanding as LinhaPreco } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { PrecoLandingRepositorio } from '../../aplicacao/portas/preco-landing.repositorio';
import { type PrazoLanding, prazoLanding } from '../../dominio/prazo-landing.valor';
import type { PrecoLanding } from '../../dominio/preco-landing';

function precoDaLinha(linha: LinhaPreco): PrecoLanding {
  return {
    prazoHoras: prazoLanding(linha.prazoHoras),
    preco: Dinheiro.deCentavos(linha.precoCentavos),
    atualizadoEm: linha.atualizadoEm,
    atualizadoPorUsuarioId: linha.atualizadoPorUsuarioId,
  };
}

/** Preço vigente por prazo (ADR-005): linha ausente = prazo indisponível (RF17). */
@Injectable()
export class PrecoLandingRepositorioPrisma implements PrecoLandingRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async listar(): Promise<PrecoLanding[]> {
    const linhas = await this.transacao.cliente.precoLanding.findMany({
      orderBy: { prazoHoras: 'asc' },
    });
    return linhas.map(precoDaLinha);
  }

  async buscar(prazo: PrazoLanding): Promise<PrecoLanding | null> {
    const linha = await this.transacao.cliente.precoLanding.findUnique({
      where: { prazoHoras: prazo },
    });
    return linha === null ? null : precoDaLinha(linha);
  }

  async salvar(preco: PrecoLanding): Promise<void> {
    const dados = {
      precoCentavos: preco.preco.centavos,
      atualizadoEm: preco.atualizadoEm,
      atualizadoPorUsuarioId: preco.atualizadoPorUsuarioId,
    };
    await this.transacao.cliente.precoLanding.upsert({
      where: { prazoHoras: preco.prazoHoras },
      create: { prazoHoras: preco.prazoHoras, ...dados },
      update: dados,
    });
  }

  async remover(prazo: PrazoLanding): Promise<void> {
    await this.transacao.cliente.precoLanding.deleteMany({ where: { prazoHoras: prazo } });
  }
}
