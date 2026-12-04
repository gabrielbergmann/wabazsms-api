import type { INestApplicationContext } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../compartilhado/aplicacao/relogio.porta';
import type { Semeador } from '../../../compartilhado/infraestrutura/semeadores/semeador';
import {
  COTACAO_REPOSITORIO,
  type CotacaoRepositorio,
} from '../aplicacao/portas/cotacao.repositorio';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../aplicacao/portas/opcoes-provedores';
import {
  PROVEDOR_REPOSITORIO,
  type ProvedorRepositorio,
} from '../aplicacao/portas/provedor.repositorio';
import {
  VALIDADOR_CONFIGURACAO,
  type ValidadorConfiguracaoPorta,
} from '../aplicacao/portas/validador-configuracao.porta';
import { CODIGOS_PROVEDOR } from '../dominio/codigo-provedor';
import { CotacaoDolar } from '../dominio/cotacao-dolar';
import { Provedor } from '../dominio/provedor.entidade';

/**
 * Seed local (spec 005): `SIMULADO` ativo com prioridade 1 (reativado se alguém o desativou); sms24h, SVN, ChipSMS e OnlineSim
 * inativos e sem credencial; uma cotação de exemplo com a data do dia. Idempotente.
 */
export class ProvedoresSemeador implements Semeador {
  readonly nome = 'provedores e cotação do dólar';

  async executar(app: INestApplicationContext): Promise<void> {
    const provedores = app.get<ProvedorRepositorio>(PROVEDOR_REPOSITORIO);
    const cotacoes = app.get<CotacaoRepositorio>(COTACAO_REPOSITORIO);
    const validador = app.get<ValidadorConfiguracaoPorta>(VALIDADOR_CONFIGURACAO);
    const geradorId = app.get<GeradorId>(GERADOR_ID);
    const relogio = app.get<Relogio>(RELOGIO);
    const transacao = app.get<GerenciadorTransacao>(GERENCIADOR_TRANSACAO);
    const opcoes = app.get<OpcoesProvedores>(OPCOES_PROVEDORES);

    await transacao.emTransacao(async () => {
      const agora = relogio.agora();
      for (const codigo of CODIGOS_PROVEDOR) {
        const existente = await provedores.bloquearPorCodigo(codigo);
        // Já existe: só garante o Simulado ativo (o ambiente local depende dele, DP-16).
        if (existente !== null && (codigo !== 'SIMULADO' || existente.dados.ativo)) continue;
        const provedor =
          existente ??
          Provedor.criar({
            id: geradorId.gerar(),
            codigo,
            configuracao: validador.normalizar(codigo, {}, {}),
            agora,
          });
        if (codigo === 'SIMULADO') {
          provedor.ativar({ producao: opcoes.producao, configuracaoCompleta: true }, agora);
        }
        await provedores.salvar(provedor);
      }

      const hoje = agora.toISOString().slice(0, 10);
      if ((await cotacoes.vigente())?.dataTexto() !== hoje) {
        await cotacoes.inserir({
          id: geradorId.gerar(),
          cotacao: CotacaoDolar.deTexto(opcoes.cotacaoInicial.valor, hoje, 'REGISTRADA'),
          registradaPorUsuarioId: null,
          criadoEm: agora,
        });
      }
    });
  }
}
