import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  CodigoRecuperacaoGuardado,
  CodigoRecuperacaoRepositorio,
  NovoCodigoRecuperacao,
} from '../../aplicacao/portas/codigo-recuperacao.repositorio';

@Injectable()
export class CodigoRecuperacaoRepositorioPrisma implements CodigoRecuperacaoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async substituir(
    usuarioId: string,
    codigos: readonly NovoCodigoRecuperacao[],
    agora: Date,
  ): Promise<void> {
    const cliente = this.transacao.cliente;
    await cliente.codigoRecuperacao.deleteMany({ where: { usuarioId } });
    await cliente.codigoRecuperacao.createMany({
      data: codigos.map((codigo) => ({ ...codigo, usuarioId, criadoEm: agora })),
    });
  }

  listarNaoUsados(usuarioId: string): Promise<CodigoRecuperacaoGuardado[]> {
    return this.transacao.cliente.codigoRecuperacao.findMany({
      where: { usuarioId, usadoEm: null },
      select: { id: true, hash: true },
      orderBy: { criadoEm: 'asc' },
    });
  }

  async marcarUsado(id: string, agora: Date): Promise<boolean> {
    const { count } = await this.transacao.cliente.codigoRecuperacao.updateMany({
      where: { id, usadoEm: null },
      data: { usadoEm: agora },
    });
    return count === 1;
  }

  async removerDoUsuario(usuarioId: string): Promise<void> {
    await this.transacao.cliente.codigoRecuperacao.deleteMany({ where: { usuarioId } });
  }
}
