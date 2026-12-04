import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

export type ResultadoConclusao = 'CONCLUIDA' | 'CONCLUSAO_PENDENTE' | 'SEM_CODIGO';

/**
 * Conclui a tentativa com código no fornecedor (RF21). Falha não afeta o pedido: a tentativa
 * continua `CODIGO_RECEBIDO` e um job repete em segundo plano (`emSegundoPlano` relança o erro
 * para o backoff da fila).
 */
@Injectable()
export class ConcluirTentativaCasoDeUso {
  constructor(
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(entrada: {
    tentativaId: string;
    emSegundoPlano?: boolean;
  }): Promise<{ resultado: ResultadoConclusao }> {
    const tentativa = await this.tentativas.buscarPorId(entrada.tentativaId);
    if (tentativa === null) throw ProvedoresErros.tentativaNaoEncontrada(entrada.tentativaId);
    if (tentativa.status === 'CONCLUIDA') return { resultado: 'CONCLUIDA' };
    const referencia = tentativa.dados.referenciaExterna;
    const provedor = await this.provedores.buscarPorId(tentativa.dados.provedorId);
    if (tentativa.status !== 'CODIGO_RECEBIDO' || referencia === null || provedor === null) {
      return { resultado: 'SEM_CODIGO' };
    }

    try {
      await this.registro.adaptadorPara(provedor).concluir(referencia);
    } catch (erro) {
      if (!(erro instanceof ErroProvedor) || entrada.emSegundoPlano === true) throw erro;
      await this.agendador.agendarConclusao(tentativa.id, this.opcoes.repeticaoSegundos * 1000);
      return { resultado: 'CONCLUSAO_PENDENTE' };
    }

    await this.transacao.emTransacao(async () => {
      const bloqueada = await this.tentativas.bloquearPorId(tentativa.id);
      if (bloqueada?.concluir(this.relogio.agora()) === true) {
        await this.tentativas.salvar(bloqueada);
      }
    });
    return { resultado: 'CONCLUIDA' };
  }
}
