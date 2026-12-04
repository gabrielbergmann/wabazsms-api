import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  IdentidadeExterna,
  IdentidadeExternaRepositorio,
  ProvedorIdentidade,
} from '../../aplicacao/portas/identidade-externa.repositorio';

@Injectable()
export class IdentidadeExternaRepositorioPrisma implements IdentidadeExternaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  buscarPorSujeito(
    provedor: ProvedorIdentidade,
    sujeito: string,
  ): Promise<IdentidadeExterna | null> {
    return this.transacao.cliente.identidadeExterna.findUnique({
      where: { provedor_sujeito: { provedor, sujeito } },
    });
  }

  async existeParaUsuario(usuarioId: string, provedor: ProvedorIdentidade): Promise<boolean> {
    const quantidade = await this.transacao.cliente.identidadeExterna.count({
      where: { usuarioId, provedor },
    });
    return quantidade > 0;
  }

  async inserir(identidade: IdentidadeExterna): Promise<void> {
    await this.transacao.cliente.identidadeExterna.create({ data: identidade });
  }
}
