import type { INestApplicationContext } from '@nestjs/common';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import type { Semeador } from '../../../compartilhado/infraestrutura/semeadores/semeador';
import { CARTEIRA_PORTA, type CarteiraPorta } from '../aplicacao/portas/carteira.porta';

const EMAIL_ADMIN_EXEMPLO = 'admin@wabazsms.localhost';
const NOME_ORGANIZACAO_EXEMPLO = 'Organização Exemplo';
/** Recarga fixa do seed (idempotente pelo id e pelo crédito único por recarga). */
export const RECARGA_SEED_ID = '01938f00-0000-7004-8000-000000000002';
const VALOR_CENTAVOS = 5_000n;

/**
 * Uma recarga `CONFIRMADA` pelo Pix simulado, de R$ 50,00, na "Organização Exemplo" (seed da
 * spec 004), com o crédito no livro-caixa, para o extrato e a lista de recargas terem exemplo.
 */
export class RecargasLocaisSemeador implements Semeador {
  readonly nome = 'recarga de exemplo (spec 004)';

  async executar(app: INestApplicationContext): Promise<void> {
    const prisma = app.get(PrismaServico);
    const admin = await prisma.usuario.findUnique({
      where: { email: EMAIL_ADMIN_EXEMPLO },
      select: { id: true },
    });
    if (admin === null) throw new Error('seed sem o Admin da Organização Exemplo');
    const organizacao = await prisma.organizacao.findFirst({
      where: { nome: NOME_ORGANIZACAO_EXEMPLO, criadaPorUsuarioId: admin.id },
      select: { id: true },
    });
    if (organizacao === null) throw new Error('seed sem a Organização Exemplo');

    const agora = new Date();
    await prisma.recarga.createMany({
      data: [
        {
          id: RECARGA_SEED_ID,
          organizacaoId: organizacao.id,
          usuarioId: admin.id,
          valorCentavos: VALOR_CENTAVOS,
          status: 'CONFIRMADA',
          adaptador: 'SIMULADO',
          referenciaGateway: `SIM-${RECARGA_SEED_ID}`,
          confirmadaEm: agora,
          valorPagoCentavos: VALOR_CENTAVOS,
          situacaoGateway: 'simulado/pago',
          criadoEm: agora,
          atualizadoEm: agora,
        },
      ],
      skipDuplicates: true,
    });
    await app.get<CarteiraPorta>(CARTEIRA_PORTA).creditarRecarga({
      organizacaoId: organizacao.id,
      recargaId: RECARGA_SEED_ID,
      valor: Dinheiro.deCentavos(VALOR_CENTAVOS),
    });
  }
}
