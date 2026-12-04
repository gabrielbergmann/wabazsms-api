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
import { TentativaEncerradaEvento } from '../../dominio/provedores.eventos';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

/**
 * O fornecedor encerrou a tentativa sem código (RF19): `CANCELADA` motivo `PROVEDOR` e evento
 * `provedores.tentativa_encerrada` para a 006 tratar como fim de tentativa.
 */
@Injectable()
export class EncerrarTentativaPeloProvedorCasoDeUso {
  constructor(
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(PUBLICADOR_EVENTOS) private readonly publicador: PublicadorEventos,
  ) {}

  async executar(tentativaId: string): Promise<boolean> {
    return this.transacao.emTransacao(async () => {
      const tentativa = await this.tentativas.bloquearPorId(tentativaId);
      if (tentativa === null) return false;
      const estavaAguardando = tentativa.status === 'AGUARDANDO_CODIGO';
      const agora = this.relogio.agora();
      if (!tentativa.encerrarPeloProvedor(agora)) return false;
      await this.tentativas.salvar(tentativa);
      if (estavaAguardando) {
        const { pedidoId, organizacaoId } = tentativa.dados;
        this.publicador.publicar(
          new TentativaEncerradaEvento(tentativa.id, pedidoId, organizacaoId, agora),
        );
      }
      return true;
    });
  }
}
