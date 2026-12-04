import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Provedor } from '../../dominio/provedor.entidade';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';

/**
 * Chamada bem-sucedida zera as falhas seguidas (RF23). Só bloqueia a linha quando há o que
 * zerar, para não serializar as compras.
 */
@Injectable()
export class RegistrarSucessoProvedorCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(provedor: Provedor): Promise<void> {
    if (provedor.dados.falhasSeguidas === 0) return;
    await this.transacao.emTransacao(async () => {
      const bloqueado = await this.provedores.bloquearPorId(provedor.id);
      if (bloqueado?.registrarSucesso(this.relogio.agora()) === true) {
        await this.provedores.salvar(bloqueado);
      }
    });
  }
}
