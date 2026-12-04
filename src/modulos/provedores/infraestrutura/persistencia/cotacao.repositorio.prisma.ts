import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { CotacaoRepositorio, NovaCotacao } from '../../aplicacao/portas/cotacao.repositorio';
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { decimalParaMicro } from './decimal';

/** `cotacoes_dolar`: a vigente é a de data mais recente e, no empate, a última registrada. */
@Injectable()
export class CotacaoRepositorioPrisma implements CotacaoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async vigente(): Promise<CotacaoDolar | null> {
    const linha = await this.transacao.cliente.cotacaoDolar.findFirst({
      orderBy: [{ informadaEm: 'desc' }, { criadoEm: 'desc' }],
    });
    return linha === null
      ? null
      : CotacaoDolar.deMicro(
          decimalParaMicro(linha.valor.toFixed(6)),
          linha.informadaEm,
          'REGISTRADA',
        );
  }

  async inserir(nova: NovaCotacao): Promise<void> {
    await this.transacao.cliente.cotacaoDolar.create({
      data: {
        id: nova.id,
        valor: nova.cotacao.formatar(),
        informadaEm: nova.cotacao.informadaEm,
        registradaPorUsuarioId: nova.registradaPorUsuarioId,
        criadoEm: nova.criadoEm,
      },
    });
  }
}
