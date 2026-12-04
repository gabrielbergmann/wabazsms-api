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
import { ErroValidacao } from '../../../../compartilhado/dominio/erro-dominio';

export interface DefinirPrioridadeEntrada {
  codigo: string;
  /** 1 a 100; menor vem primeiro no desempate. */
  prioridade: number;
  ator: AtorPlataforma;
}

/** Muda a prioridade de desempate do provedor (RF26). */
@Injectable()
export class DefinirPrioridadeProvedorCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(VALIDADOR_CONFIGURACAO) private readonly validador: ValidadorConfiguracaoPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
  ) {}

  async executar(entrada: DefinirPrioridadeEntrada): Promise<void> {
    const codigo = exigirCodigoProvedor(entrada.codigo);
    if (
      !Number.isInteger(entrada.prioridade) ||
      entrada.prioridade < 1 ||
      entrada.prioridade > 100
    ) {
      throw new ErroValidacao([
        { campo: 'prioridade', mensagem: 'Use um número inteiro de 1 a 100.' },
      ]);
    }
    await this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const provedor = await bloquearOuCriarProvedor(
        { provedores: this.provedores, validador: this.validador, geradorId: this.geradorId },
        codigo,
        agora,
      );
      const anterior = provedor.dados.prioridade;
      provedor.definirPrioridade(entrada.prioridade, agora);
      await this.provedores.salvar(provedor);
      await this.auditoria.registrar({
        acao: 'provedores.prioridade_alterada',
        ...dadosAtor(entrada.ator),
        recursoTipo: 'provedor',
        recursoId: codigo,
        dados: { anterior, nova: entrada.prioridade },
      });
    });
  }
}
