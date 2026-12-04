import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { CarteiraRepositorio } from '../../aplicacao/portas/carteira.repositorio';
import { Carteira, carteiraVazia } from '../../dominio/carteira.entidade';

interface LinhaCarteira {
  id: string;
}

/**
 * Carteira (ADR-001 e ADR-002 da spec 004). O saldo é o do último lançamento: a leitura do
 * último vem depois do `FOR UPDATE`, então duas operações da mesma organização se enfileiram.
 * `$queryRaw` (e não TypedSQL) porque o TypedSQL precisa de banco para gerar (ADR-003.12).
 */
@Injectable()
export class CarteiraRepositorioPrisma implements CarteiraRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async obterOuCriarBloqueada(
    organizacaoId: string,
    idSeNova: string,
    agora: Date,
  ): Promise<Carteira> {
    const cliente = this.transacao.cliente;
    await cliente.$executeRaw`
      INSERT INTO carteiras (id, organizacao_id, moeda, criado_em)
      VALUES (${idSeNova}::uuid, ${organizacaoId}::uuid, 'BRL', ${agora})
      ON CONFLICT (organizacao_id) DO NOTHING`;
    const [linha] = await cliente.$queryRaw<LinhaCarteira[]>`
      SELECT id::text AS id FROM carteiras WHERE organizacao_id = ${organizacaoId}::uuid FOR UPDATE`;
    if (linha === undefined) throw new Error('Carteira não encontrada depois de criar.');
    return this.comSaldo(linha.id, organizacaoId);
  }

  async obter(organizacaoId: string): Promise<Carteira | null> {
    const linha = await this.transacao.cliente.carteira.findUnique({
      where: { organizacaoId },
      select: { id: true },
    });
    return linha === null ? null : this.comSaldo(linha.id, organizacaoId);
  }

  private async comSaldo(carteiraId: string, organizacaoId: string): Promise<Carteira> {
    const ultimo = await this.transacao.cliente.lancamento.findFirst({
      where: { carteiraId },
      orderBy: { sequencia: 'desc' },
      select: {
        sequencia: true,
        saldoDisponivelAposCentavos: true,
        saldoReservadoAposCentavos: true,
      },
    });
    if (ultimo === null) return carteiraVazia(carteiraId, organizacaoId);
    return Carteira.reconstituir({
      id: carteiraId,
      organizacaoId,
      saldoDisponivel: Dinheiro.deCentavos(ultimo.saldoDisponivelAposCentavos),
      saldoReservado: Dinheiro.deCentavos(ultimo.saldoReservadoAposCentavos),
      sequencia: ultimo.sequencia,
    });
  }
}
