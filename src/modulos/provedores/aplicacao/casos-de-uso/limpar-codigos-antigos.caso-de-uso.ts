import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

const UM_DIA_MS = 86_400_000;

/** Apaga código e texto do SMS recebidos há mais de N dias (RF30, RF-PED-13). */
@Injectable()
export class LimparCodigosAntigosCasoDeUso {
  constructor(
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(): Promise<{ apagadas: number }> {
    const agora = this.relogio.agora();
    const limite = new Date(agora.getTime() - this.opcoes.retencaoCodigoDias * UM_DIA_MS);
    return { apagadas: await this.tentativas.apagarCodigosAntigos(limite, agora) };
  }
}
