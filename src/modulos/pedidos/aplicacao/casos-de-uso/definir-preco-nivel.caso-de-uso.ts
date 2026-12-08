import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { NivelPedido } from '../../dominio/nivel';
import { type PrecoNivel, precoValidado } from '../../dominio/preco-nivel';
import {
  PRECO_NIVEL_REPOSITORIO,
  type PrecoNivelRepositorio,
} from '../portas/preco-nivel.repositorio';

export interface EntradaDefinirPrecoNivel {
  nivel: NivelPedido;
  /** `null` remove o preço (nível indisponível). */
  precoCentavos: number | null;
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF28 (HU08; rota na 010): o Super Admin define ou remove o preço de um nível. Vale só para
 * pedidos novos (o pedido congela o preço, ADR-011). Auditoria `pedidos.preco_definido`.
 */
@Injectable()
export class DefinirPrecoNivelCasoDeUso {
  constructor(
    @Inject(PRECO_NIVEL_REPOSITORIO) private readonly precos: PrecoNivelRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaDefinirPrecoNivel): Promise<PrecoNivel> {
    const preco = precoValidado(entrada.precoCentavos);
    const novo: PrecoNivel = {
      nivel: entrada.nivel,
      preco,
      atualizadoPorUsuarioId: entrada.usuarioId,
      atualizadoEm: this.relogio.agora(),
    };
    await this.transacao.emTransacao(async () => {
      const anterior = await this.precos.buscar(entrada.nivel);
      await this.precos.salvar(novo);
      await this.auditoria.registrar({
        acao: 'pedidos.preco_definido',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        recursoTipo: 'preco_nivel',
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: {
          nivel: entrada.nivel,
          anteriorCentavos: anterior?.preco?.centavos.toString() ?? null,
          novoCentavos: preco?.centavos.toString() ?? null,
        },
      });
    });
    return novo;
  }
}
