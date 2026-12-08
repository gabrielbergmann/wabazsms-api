import { Inject, Injectable } from '@nestjs/common';
import { AVISO_VENDA_CONCLUIDA, NIVEIS_PEDIDO, type NivelPedido } from '../../dominio/nivel';
import { OPCOES_PEDIDOS, type OpcoesPedidos } from '../opcoes-pedidos';
import { NUMEROS_PORTA, type NumerosPorta } from '../portas/numeros.porta';
import {
  PRECO_NIVEL_REPOSITORIO,
  type PrecoNivelRepositorio,
} from '../portas/preco-nivel.repositorio';

export interface PrecoDoNivel {
  nivel: NivelPedido;
  precoCentavos: number | null;
  disponivel: boolean;
  tentativasMaximas: number;
  janelaMinutos: number;
}

export interface Precos {
  itens: PrecoDoNivel[];
  avisoVendaConcluida: string;
}

/**
 * RF01 e RF02 (HU01): preço, disponibilidade, tentativas e janela de cada nível, com o aviso
 * de venda concluída. Nível sem preço ou sem candidato até o preço fica indisponível (DP-01).
 */
@Injectable()
export class ConsultarPrecosCasoDeUso {
  constructor(
    @Inject(PRECO_NIVEL_REPOSITORIO) private readonly precos: PrecoNivelRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(OPCOES_PEDIDOS) private readonly opcoes: OpcoesPedidos,
  ) {}

  async executar(): Promise<Precos> {
    const gravados = new Map(
      (await this.precos.listar()).map((preco) => [preco.nivel, preco.preco]),
    );
    const comPreco: Partial<Record<NivelPedido, bigint>> = {};
    for (const [nivel, preco] of gravados) {
      if (preco !== null) comPreco[nivel] = preco.centavos;
    }
    const disponivel = await this.numeros.disponibilidade(comPreco);
    const itens = NIVEIS_PEDIDO.map((nivel) => {
      const preco = gravados.get(nivel) ?? null;
      return {
        nivel,
        precoCentavos: preco === null ? null : preco.centavosComoNumero(),
        disponivel: preco !== null && disponivel[nivel],
        tentativasMaximas: this.opcoes.tentativasPorNivel[nivel],
        janelaMinutos: Math.floor(this.opcoes.janelaSegundos / 60),
      };
    });
    return { itens, avisoVendaConcluida: AVISO_VENDA_CONCLUIDA };
  }
}
