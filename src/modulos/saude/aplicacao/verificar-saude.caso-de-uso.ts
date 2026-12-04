import { Inject, Injectable } from '@nestjs/common';
import {
  type NomeDependencia,
  VERIFICADORES_SAUDE,
  type VerificadorSaude,
} from './verificador-saude.porta';

export type EstadoDependencia = 'ok' | 'falha';

export interface RelatorioSaude {
  status: 'ok' | 'indisponivel';
  verificacoes: Record<NomeDependencia, EstadoDependencia>;
}

export const TEMPO_LIMITE_VERIFICACAO_MS = 2000;

/** RF29: verifica banco e Redis em paralelo, cada um com tempo limite. */
@Injectable()
export class VerificarSaudeCasoDeUso {
  constructor(
    @Inject(VERIFICADORES_SAUDE) private readonly verificadores: readonly VerificadorSaude[],
  ) {}

  async executar(): Promise<RelatorioSaude> {
    const resultados = await Promise.all(
      this.verificadores.map(async (verificador) => {
        const estado: EstadoDependencia = (await this.comTempoLimite(verificador)) ? 'ok' : 'falha';
        return [verificador.nome, estado] as const;
      }),
    );
    const verificacoes: Record<NomeDependencia, EstadoDependencia> = {
      banco: 'falha',
      redis: 'falha',
      ...Object.fromEntries(resultados),
    };
    const tudoOk = resultados.every(([, estado]) => estado === 'ok');
    return { status: tudoOk ? 'ok' : 'indisponivel', verificacoes };
  }

  private async comTempoLimite(verificador: VerificadorSaude): Promise<boolean> {
    let temporizador: NodeJS.Timeout | undefined;
    const limite = new Promise<boolean>((resolver) => {
      temporizador = setTimeout(() => {
        resolver(false);
      }, TEMPO_LIMITE_VERIFICACAO_MS);
    });
    try {
      return await Promise.race([verificador.verificar().catch(() => false), limite]);
    } finally {
      clearTimeout(temporizador);
    }
  }
}
