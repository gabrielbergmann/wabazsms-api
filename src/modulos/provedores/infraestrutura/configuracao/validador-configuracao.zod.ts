import { Inject, Injectable } from '@nestjs/common';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../../aplicacao/portas/opcoes-provedores';
import type { ValidadorConfiguracaoPorta } from '../../aplicacao/portas/validador-configuracao.porta';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import { validarConfiguracao } from './configuracao-provedores';

/** Valida `provedores.configuracao` pelo esquema Zod do protocolo (RF25). */
@Injectable()
export class ValidadorConfiguracaoZod implements ValidadorConfiguracaoPorta {
  constructor(@Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores) {}

  normalizar(
    codigo: CodigoProvedor,
    atual: Record<string, unknown>,
    mudancas: Record<string, unknown>,
  ): Record<string, unknown> {
    const resultado = validarConfiguracao(codigo, { ...atual, ...mudancas }, this.opcoes.producao);
    if (!resultado.valida) throw ProvedoresErros.configuracaoInvalida(resultado.campos);
    return resultado.configuracao;
  }

  completaParaAtivar(codigo: CodigoProvedor, configuracao: Record<string, unknown>): boolean {
    const resultado = validarConfiguracao(codigo, configuracao, this.opcoes.producao);
    if (!resultado.valida) return false;
    if (codigo !== 'ONLINESIM') return true;
    return (
      resultado.configuracao['servico'] !== undefined &&
      resultado.configuracao['pais'] !== undefined
    );
  }
}
