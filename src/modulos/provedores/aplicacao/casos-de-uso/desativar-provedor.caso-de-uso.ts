import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  VALIDADOR_CONFIGURACAO,
  type ValidadorConfiguracaoPorta,
} from '../portas/validador-configuracao.porta';
import { dadosAtor } from './ator-plataforma';
import { bloquearOuCriarProvedor, exigirCodigoProvedor } from './provedor-alteravel';
import type { AlterarProvedorEntrada } from './ativar-provedor.caso-de-uso';

/** Tira o provedor do roteamento (RF26): a próxima escolha já não o considera. */
@Injectable()
export class DesativarProvedorCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(VALIDADOR_CONFIGURACAO) private readonly validador: ValidadorConfiguracaoPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
  ) {}

  async executar(entrada: AlterarProvedorEntrada): Promise<void> {
    const codigo = exigirCodigoProvedor(entrada.codigo);
    await this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const provedor = await bloquearOuCriarProvedor(
        { provedores: this.provedores, validador: this.validador, geradorId: this.geradorId },
        codigo,
        agora,
      );
      provedor.desativar(agora);
      await this.provedores.salvar(provedor);
      await this.auditoria.registrar({
        acao: 'provedores.desativado',
        ...dadosAtor(entrada.ator),
        recursoTipo: 'provedor',
        recursoId: codigo,
      });
    });
  }
}
