import { Injectable } from '@nestjs/common';
import { NIVEIS, type Nivel } from '../../dominio/codigo-provedor';
import { ESTRATEGIAS_POR_NIVEL } from '../../dominio/estrategias';
import { LeitorCandidatos } from '../roteamento/leitor-candidatos';

export interface ConsultarDisponibilidadeEntrada {
  precosVendaCentavos: Partial<Record<Nivel, bigint>>;
  /** Com pedido, exclui os provedores que já deram número nele (decisão de troca, 006). */
  pedidoId?: string;
}

/**
 * Diz, por nível, se existe ao menos um candidato pela estratégia (aplicando o preço de venda,
 * RF11). Só lê banco e cache (RF06). Nível sem preço informado sai `false`.
 */
@Injectable()
export class ConsultarDisponibilidadeNiveisCasoDeUso {
  constructor(private readonly leitor: LeitorCandidatos) {}

  async executar(entrada: ConsultarDisponibilidadeEntrada): Promise<Record<Nivel, boolean>> {
    const { candidatos } = await this.leitor.ler(entrada.pedidoId ?? null);
    const resultado: Record<Nivel, boolean> = { BRONZE: false, SILVER: false, GOLD: false };
    for (const nivel of NIVEIS) {
      const preco = entrada.precosVendaCentavos[nivel];
      resultado[nivel] =
        preco !== undefined && ESTRATEGIAS_POR_NIVEL[nivel].ordenar(candidatos, preco).length > 0;
    }
    return resultado;
  }
}
