import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { PrecoNivel as LinhaPrecoNivel } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { PrecoNivelRepositorio } from '../../aplicacao/portas/preco-nivel.repositorio';
import type { NivelPedido } from '../../dominio/nivel';
import type { PrecoNivel } from '../../dominio/preco-nivel';

function precoDaLinha(linha: LinhaPrecoNivel): PrecoNivel {
  return {
    nivel: linha.nivel,
    preco: linha.precoCentavos === null ? null : Dinheiro.deCentavos(linha.precoCentavos),
    atualizadoPorUsuarioId: linha.atualizadoPorUsuarioId,
    atualizadoEm: linha.atualizadoEm,
  };
}

/** Preço de cada nível (RF28, ADR-011): uma linha por nível, gravada por upsert. */
@Injectable()
export class PrecoNivelRepositorioPrisma implements PrecoNivelRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async listar(): Promise<PrecoNivel[]> {
    const linhas = await this.transacao.cliente.precoNivel.findMany();
    return linhas.map(precoDaLinha);
  }

  async buscar(nivel: NivelPedido): Promise<PrecoNivel | null> {
    const linha = await this.transacao.cliente.precoNivel.findUnique({ where: { nivel } });
    return linha === null ? null : precoDaLinha(linha);
  }

  async salvar(preco: PrecoNivel): Promise<void> {
    const dados = {
      precoCentavos: preco.preco?.centavos ?? null,
      atualizadoPorUsuarioId: preco.atualizadoPorUsuarioId,
      atualizadoEm: preco.atualizadoEm,
    };
    await this.transacao.cliente.precoNivel.upsert({
      where: { nivel: preco.nivel },
      create: { nivel: preco.nivel, ...dados },
      update: dados,
    });
  }
}
