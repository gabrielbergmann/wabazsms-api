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
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { COTACAO_REPOSITORIO, type CotacaoRepositorio } from '../portas/cotacao.repositorio';
import { type AtorPlataforma, dadosAtor } from './ator-plataforma';

export interface RegistrarCotacaoDolarEntrada {
  /** Texto com ponto e até 6 casas, entre 1 e 20 (ex.: "5.432100"). */
  valor: string;
  /** `AAAA-MM-DD`. */
  informadaEm: string;
  ator: AtorPlataforma;
}

export interface CotacaoRegistrada {
  valor: string;
  informadaEm: string;
}

/** Super Admin registra a cotação do dólar, que passa a valer na hora (RF07). */
@Injectable()
export class RegistrarCotacaoDolarCasoDeUso {
  constructor(
    @Inject(COTACAO_REPOSITORIO) private readonly cotacoes: CotacaoRepositorio,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
  ) {}

  async executar(entrada: RegistrarCotacaoDolarEntrada): Promise<CotacaoRegistrada> {
    const cotacao = CotacaoDolar.deTexto(entrada.valor, entrada.informadaEm, 'REGISTRADA');
    const id = this.geradorId.gerar();
    await this.transacao.emTransacao(async () => {
      await this.cotacoes.inserir({
        id,
        cotacao,
        registradaPorUsuarioId: entrada.ator.usuarioId ?? null,
        criadoEm: this.relogio.agora(),
      });
      await this.auditoria.registrar({
        acao: 'provedores.cotacao_registrada',
        ...dadosAtor(entrada.ator),
        recursoTipo: 'cotacao_dolar',
        recursoId: id,
        dados: { valor: cotacao.formatar(), informadaEm: cotacao.dataTexto() },
      });
    });
    return { valor: cotacao.formatar(), informadaEm: cotacao.dataTexto() };
  }
}
