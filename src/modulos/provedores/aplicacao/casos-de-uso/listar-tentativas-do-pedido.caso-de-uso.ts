import { Inject, Injectable } from '@nestjs/common';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { type TentativaVisao, visaoDaTentativa } from './tentativa-visao';

/** Tentativas de um pedido em ordem, sem dados do fornecedor (contrato da 006). */
@Injectable()
export class ListarTentativasDoPedidoCasoDeUso {
  constructor(
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
  ) {}

  async executar(entrada: { pedidoId: string }): Promise<TentativaVisao[]> {
    const [tentativas, provedores] = await Promise.all([
      this.tentativas.listarDoPedido(entrada.pedidoId),
      this.provedores.listar(),
    ]);
    const suportaPorId = new Map(
      provedores.map((provedor) => [
        provedor.id,
        this.registro.capacidadesDe(provedor.codigo, provedor.dados.configuracao).suportaNovoSms,
      ]),
    );
    return tentativas.map((tentativa) =>
      visaoDaTentativa(tentativa, suportaPorId.get(tentativa.dados.provedorId) ?? false),
    );
  }
}
