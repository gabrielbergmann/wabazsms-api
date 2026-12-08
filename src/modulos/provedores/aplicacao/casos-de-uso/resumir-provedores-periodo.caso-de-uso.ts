import { Inject, Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { CODIGOS_PROVEDOR, type CodigoProvedor } from '../../dominio/codigo-provedor';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

const BPS = 10_000;

/** Indicadores de um provedor no período (painel da plataforma, spec 010, RF29). */
export interface IndicadoresProvedor {
  id: string;
  codigo: CodigoProvedor;
  nome: string;
  tentativas: number;
  sucessos: number;
  /** `sucessos × 10 000 ÷ tentativas`, para baixo; 0 sem tentativa. */
  taxaEntregaBps: number;
  /** Média do número ao código, para baixo; `null` sem sucesso. */
  tempoMedioAteCodigoSegundos: number | null;
  custo: Dinheiro;
}

/**
 * Indicadores por provedor configurado no período `[inicio, fim)`, numa consulta agregada sobre
 * as tentativas (fonte única, ADR-007 da spec 010), na ordem do catálogo.
 */
@Injectable()
export class ResumirProvedoresPeriodoCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
  ) {}

  async executar(entrada: { inicio: Date; fim: Date }): Promise<IndicadoresProvedor[]> {
    const [provedores, resumos] = await Promise.all([
      this.provedores.listar(),
      this.tentativas.resumirPorProvedor(entrada.inicio, entrada.fim),
    ]);
    const ordem = (codigo: CodigoProvedor) => CODIGOS_PROVEDOR.indexOf(codigo);
    return [...provedores]
      .sort((a, b) => ordem(a.codigo) - ordem(b.codigo))
      .map((provedor) => {
        const resumo = resumos.get(provedor.id);
        const tentativas = resumo?.tentativas ?? 0;
        const sucessos = resumo?.sucessos ?? 0;
        return {
          id: provedor.id,
          codigo: provedor.codigo,
          nome: provedor.dados.nome,
          tentativas,
          sucessos,
          taxaEntregaBps: tentativas === 0 ? 0 : Math.floor((sucessos * BPS) / tentativas),
          tempoMedioAteCodigoSegundos:
            sucessos === 0 ? null : Math.floor((resumo?.segundosAteCodigo ?? 0) / sucessos),
          custo: Dinheiro.deCentavos(resumo?.custoBrlCentavos ?? 0n),
        };
      });
  }
}
