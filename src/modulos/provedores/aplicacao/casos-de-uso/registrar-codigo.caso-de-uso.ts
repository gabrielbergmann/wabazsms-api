import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  PUBLICADOR_EVENTOS,
  type PublicadorEventos,
} from '../../../../compartilhado/aplicacao/publicador-eventos.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { CodigoRecebidoEvento } from '../../dominio/provedores.eventos';
import type { ResultadoCodigo } from '../../dominio/tentativa.entidade';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

/**
 * Grava o código lido no fornecedor (RF18). Único caminho de entrada do código (ADR-007):
 * idempotente (código igual não gera evento) e publica `provedores.codigo_recebido` depois
 * do commit.
 */
@Injectable()
export class RegistrarCodigoCasoDeUso {
  constructor(
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(PUBLICADOR_EVENTOS) private readonly publicador: PublicadorEventos,
  ) {}

  async executar(entrada: {
    tentativaId: string;
    codigo: string;
    textoSms: string | null;
  }): Promise<ResultadoCodigo> {
    return this.transacao.emTransacao(async () => {
      const tentativa = await this.tentativas.bloquearPorId(entrada.tentativaId);
      if (tentativa === null) return { mudou: false, primeiroCodigo: false };
      const agora = this.relogio.agora();
      const resultado = tentativa.registrarCodigo(entrada.codigo, entrada.textoSms, agora);
      if (!resultado.mudou) return resultado;
      await this.tentativas.salvar(tentativa);
      const { pedidoId, organizacaoId } = tentativa.dados;
      this.publicador.publicar(
        new CodigoRecebidoEvento(
          tentativa.id,
          pedidoId,
          organizacaoId,
          resultado.primeiroCodigo,
          agora,
        ),
      );
      return resultado;
    });
  }
}
