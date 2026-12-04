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
import { type AtorPlataforma, dadosAtor } from './ator-plataforma';
import { bloquearOuCriarProvedor, exigirCodigoProvedor } from './provedor-alteravel';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { TOKEN_WEBHOOK, type TokenWebhookPorta } from '../portas/token-webhook.porta';

/** Caminho público do webhook da OnlineSim (o token vai no fim). */
export const CAMINHO_WEBHOOK_ONLINESIM = '/v1/webhooks/provedores/onlinesim';

/**
 * Gera o token secreto da URL do webhook da OnlineSim (RF28): guarda só o hash, devolve a URL
 * uma única vez e invalida o token anterior.
 */
@Injectable()
export class GerarTokenWebhookOnlineSimCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(VALIDADOR_CONFIGURACAO) private readonly validador: ValidadorConfiguracaoPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(TOKEN_WEBHOOK) private readonly tokens: TokenWebhookPorta,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(entrada: { ator: AtorPlataforma }): Promise<{ url: string }> {
    const codigo = exigirCodigoProvedor('ONLINESIM');
    const { token, hash } = this.tokens.gerar();
    await this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const provedor = await bloquearOuCriarProvedor(
        { provedores: this.provedores, validador: this.validador, geradorId: this.geradorId },
        codigo,
        agora,
      );
      provedor.definirTokenWebhookHash(hash, agora);
      await this.provedores.salvar(provedor);
      await this.auditoria.registrar({
        acao: 'provedores.token_webhook_gerado',
        ...dadosAtor(entrada.ator),
        recursoTipo: 'provedor',
        recursoId: codigo,
      });
    });
    return { url: `${this.opcoes.apiUrl.replace(/\/$/, '')}${CAMINHO_WEBHOOK_ONLINESIM}/${token}` };
  }
}
