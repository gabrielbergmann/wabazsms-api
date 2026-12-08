import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import { AGENDADOR_SALDO, type AgendadorSaldoPorta } from '../portas/agendador-saldo.porta';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import { exigirCodigoProvedor } from './provedor-alteravel';

export interface SaldoSolicitado {
  codigo: CodigoProvedor;
  solicitadoEm: Date;
}

/**
 * Enfileira a leitura do saldo de um provedor configurado (spec 010, RF09); a resposta não
 * espera o fornecedor. Provedor fora do catálogo: 404; sem linha gravada: credencial ausente.
 */
@Injectable()
export class SolicitarAtualizacaoSaldoCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(AGENDADOR_SALDO) private readonly agendador: AgendadorSaldoPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: { codigo: string }): Promise<SaldoSolicitado> {
    const codigo = exigirCodigoProvedor(entrada.codigo);
    const provedor = await this.provedores.buscarPorCodigo(codigo);
    if ((provedor?.dados.credencialCifrada ?? null) === null) {
      throw ProvedoresErros.credencialAusente(codigo);
    }
    await this.agendador.solicitarAtualizacao(codigo);
    return { codigo, solicitadoEm: this.relogio.agora() };
  }
}
