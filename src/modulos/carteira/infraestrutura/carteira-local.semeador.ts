import type { INestApplicationContext } from '@nestjs/common';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import type { Semeador } from '../../../compartilhado/infraestrutura/semeadores/semeador';
import { AceitarTermosCasoDeUso } from '../aplicacao/casos-de-uso/aceitar-termos.caso-de-uso';
import { AjustarSaldoCasoDeUso } from '../aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { OPCOES_CARTEIRA, type OpcoesCarteira } from '../aplicacao/opcoes-carteira';

const EMAIL_ADMIN_EXEMPLO = 'admin@wabazsms.localhost';
const NOME_ORGANIZACAO_EXEMPLO = 'Organização Exemplo';
/** Referência fixa do ajuste do seed: rodar de novo não credita outra vez (spec 004). */
export const AJUSTE_SEED_ID = '01938f00-0000-7004-8000-000000000001';
const SALDO_TESTE_CENTAVOS = 20_000n;
const MOTIVO_SEED = 'Saldo de teste do ambiente local';

/**
 * Carteira da "Organização Exemplo" (seed da spec 004): `AJUSTE` de +R$ 200,00 pelo
 * `SISTEMA` e aceite dos Termos da versão atual pelo Admin. Idempotente.
 */
export class CarteiraLocalSemeador implements Semeador {
  readonly nome = 'carteira de exemplo (spec 004)';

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

    await app.get(AjustarSaldoCasoDeUso).executar({
      organizacaoId: organizacao.id,
      valor: Dinheiro.deCentavos(SALDO_TESTE_CENTAVOS),
      motivo: MOTIVO_SEED,
      autor: { tipo: 'SISTEMA', id: null },
      ajusteId: AJUSTE_SEED_ID,
    });
    await app.get(AceitarTermosCasoDeUso).executar({
      usuarioId: admin.id,
      organizacaoId: organizacao.id,
      versao: app.get<OpcoesCarteira>(OPCOES_CARTEIRA).termosVersaoAtual,
      ip: null,
    });
  }
}
