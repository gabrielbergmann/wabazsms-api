import type { INestApplicationContext } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../compartilhado/aplicacao/gerador-id.porta';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import type { Semeador } from '../../../compartilhado/infraestrutura/semeadores/semeador';

const EMAIL_ADMIN_EXEMPLO = 'admin@wabazsms.localhost';
const NOME_ORGANIZACAO_EXEMPLO = 'Organização Exemplo';

interface NotificacaoExemplo {
  tipo: string;
  titulo: string;
  mensagem: string;
  link: string;
  referencia: string;
  lida: boolean;
  minutosAtras: number;
}

/** Textos de exemplo, sem código recebido nem dado pessoal (RF28). */
const EXEMPLOS: readonly NotificacaoExemplo[] = [
  {
    tipo: 'pedido.codigo_recebido',
    titulo: 'Código recebido',
    mensagem: 'O código do número +55 11 98842-7310 chegou.',
    link: '/pedidos',
    referencia: 'exemplo-1',
    lida: false,
    minutosAtras: 5,
  },
  {
    tipo: 'carteira.recarga_confirmada',
    titulo: 'Recarga confirmada',
    mensagem: 'A recarga de R$ 100,00 por Pix foi confirmada e o saldo já está disponível.',
    link: '/carteira',
    referencia: 'exemplo-2',
    lida: false,
    minutosAtras: 60,
  },
  {
    tipo: 'pedido.expirado',
    titulo: 'Pedido expirado',
    mensagem: 'O número do pedido expirou sem código. O valor voltou para o saldo.',
    link: '/pedidos',
    referencia: 'exemplo-3',
    lida: true,
    minutosAtras: 180,
  },
];

/**
 * Três notificações de exemplo para o Admin na "Organização Exemplo" (seed da spec 003), uma
 * já lida. Idempotente pela chave de deduplicação.
 */
export class NotificacoesLocaisSemeador implements Semeador {
  readonly nome = 'notificacoes de exemplo (spec 003)';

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

    const agora = Date.now();
    for (const exemplo of EXEMPLOS) {
      const criadoEm = new Date(agora - exemplo.minutosAtras * 60_000);
      const chaveDeduplicacao = `seed:${exemplo.tipo}:${exemplo.referencia}`;
      await prisma.notificacao.upsert({
        where: {
          usuarioId_chaveDeduplicacao: { usuarioId: admin.id, chaveDeduplicacao },
        },
        create: {
          id: geradorId.gerar(),
          usuarioId: admin.id,
          organizacaoId: organizacao.id,
          tipo: exemplo.tipo,
          titulo: exemplo.titulo,
          mensagem: exemplo.mensagem,
          link: exemplo.link,
          referenciaTipo: 'exemplo',
          referenciaId: exemplo.referencia,
          chaveDeduplicacao,
          lidaEm: exemplo.lida ? criadoEm : null,
          criadoEm,
        },
        update: {},
      });
    }
  }
}
