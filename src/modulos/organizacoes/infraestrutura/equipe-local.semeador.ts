import type { INestApplicationContext } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../compartilhado/aplicacao/gerador-id.porta';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import type { Semeador } from '../../../compartilhado/infraestrutura/semeadores/semeador';
import { GeradorTokenConviteNode } from './adaptadores/gerador-token-convite.node';

/** DADOS DE TESTE do ambiente local (spec 003). Não é segredo: só o e-mail convidado. */
export const EMAIL_CONVIDADO_LOCAL = 'convidado@wabazsms.localhost';
const NOME_ORGANIZACAO_EXEMPLO = 'Organização Exemplo';
const EMAIL_ADMIN_EXEMPLO = 'admin@wabazsms.localhost';
const VALIDADE_MS = 7 * 86_400_000;

/**
 * Um convite `PENDENTE` de Operador na "Organização Exemplo" (seed da spec 003), para a tela
 * de convites. O token não é guardado nem exibido (só o hash); para testar o aceite, reenvie
 * o convite e pegue o link no Mailpit. Idempotente: renova a validade se já existir.
 */
export class EquipeLocalSemeador implements Semeador {
  readonly nome = 'convite de exemplo (spec 003)';

  async executar(app: INestApplicationContext): Promise<void> {
    const prisma = app.get(PrismaServico);
    const geradorId = app.get<GeradorId>(GERADOR_ID);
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
    const expiraEm = new Date(agora.getTime() + VALIDADE_MS);
    const pendente = await prisma.convite.findFirst({
      where: { organizacaoId: organizacao.id, email: EMAIL_CONVIDADO_LOCAL, status: 'PENDENTE' },
      select: { id: true },
    });
    if (pendente !== null) {
      await prisma.convite.update({
        where: { id: pendente.id },
        data: { expiraEm, atualizadoEm: agora },
      });
      return;
    }
    await prisma.convite.create({
      data: {
        id: geradorId.gerar(),
        organizacaoId: organizacao.id,
        email: EMAIL_CONVIDADO_LOCAL,
        perfil: 'OPERADOR',
        status: 'PENDENTE',
        tokenHash: new GeradorTokenConviteNode().gerar().hash,
        expiraEm,
        envios: 1,
        ultimoEnvioEm: agora,
        convidadoPorUsuarioId: admin.id,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
  }
}
