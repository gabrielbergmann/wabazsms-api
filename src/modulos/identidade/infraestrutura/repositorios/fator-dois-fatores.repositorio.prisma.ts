import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  FatorDoisFatores,
  FatorDoisFatoresRepositorio,
} from '../../aplicacao/portas/fator-dois-fatores.repositorio';

@Injectable()
export class FatorDoisFatoresRepositorioPrisma implements FatorDoisFatoresRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  buscarPorUsuario(usuarioId: string): Promise<FatorDoisFatores | null> {
    return this.transacao.cliente.fatorDoisFatores.findUnique({ where: { usuarioId } });
  }

  async buscarPorUsuarioComBloqueio(usuarioId: string): Promise<FatorDoisFatores | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM fatores_dois_fatores WHERE usuario_id = ${usuarioId}::uuid FOR UPDATE`;
    return this.buscarPorUsuario(usuarioId);
  }

  async usuariosComFatorAtivo(usuarioIds: readonly string[]): Promise<Set<string>> {
    const linhas = await this.transacao.cliente.fatorDoisFatores.findMany({
      where: { usuarioId: { in: [...usuarioIds] }, ativadoEm: { not: null } },
      select: { usuarioId: true },
    });
    return new Set(linhas.map((linha) => linha.usuarioId));
  }

  async salvar(fator: FatorDoisFatores): Promise<void> {
    const { id, usuarioId, ...dados } = fator;
    await this.transacao.cliente.fatorDoisFatores.upsert({
      where: { usuarioId },
      create: { id, usuarioId, ...dados },
      update: dados,
    });
  }

  async removerDoUsuario(usuarioId: string): Promise<void> {
    await this.transacao.cliente.fatorDoisFatores.deleteMany({ where: { usuarioId } });
  }
}
