import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { ajusteValidado } from '../../dominio/dinheiro-plataforma';
import { motivoValidado } from '../../dominio/motivo';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import type { AtorPlataforma } from '../ator-plataforma';
import { OPCOES_ADMINISTRACAO, type OpcoesAdministracao } from '../opcoes-administracao';
import {
  type AjusteRealizado,
  CARTEIRA_PLATAFORMA,
  type CarteiraPlataformaPorta,
} from '../portas/carteira-plataforma.porta';
import {
  ORGANIZACOES_PLATAFORMA,
  type OrganizacoesPlataformaPorta,
} from '../portas/organizacoes-plataforma.porta';

/** Código da 004 para o ajuste que deixaria o disponível negativo. */
const AJUSTE_SALDO_NEGATIVO = 'CARTEIRA_AJUSTE_SALDO_NEGATIVO';

export interface EntradaAjusteManual {
  organizacaoId: string;
  /** Com sinal: positivo credita, negativo debita (ADR-003). */
  valorCentavos: number;
  motivo: string;
  ator: AtorPlataforma;
}

/**
 * RF25 e RF26 (ADR-003): ajuste manual com sinal, motivo de 10 a 500 caracteres e teto
 * `PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS`. Grava o lançamento `AJUSTE` pela 004, que audita
 * `carteira.ajuste_manual` na mesma transação; o débito que negativaria o disponível responde
 * `CARTEIRA_SALDO_INSUFICIENTE`. A repetição pela mesma `Idempotency-Key` é do interceptor.
 */
@Injectable()
export class AjustarSaldoManualmenteCasoDeUso {
  constructor(
    @Inject(CARTEIRA_PLATAFORMA) private readonly carteira: CarteiraPlataformaPorta,
    @Inject(ORGANIZACOES_PLATAFORMA) private readonly organizacoes: OrganizacoesPlataformaPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_ADMINISTRACAO) private readonly opcoes: OpcoesAdministracao,
  ) {}

  async executar(entrada: EntradaAjusteManual): Promise<AjusteRealizado> {
    const motivo = motivoValidado(entrada.motivo);
    const valor = ajusteValidado(entrada.valorCentavos, this.opcoes.ajusteMaximo);
    if (!(await this.organizacoes.existe(entrada.organizacaoId))) {
      throw PlataformaErros.organizacaoNaoEncontrada();
    }
    try {
      return await this.transacao.emTransacao(() =>
        this.carteira.ajustar({
          organizacaoId: entrada.organizacaoId,
          valor,
          motivo,
          ator: entrada.ator,
        }),
      );
    } catch (erro) {
      if (erro instanceof ErroDominio && erro.codigo === AJUSTE_SALDO_NEGATIVO) {
        throw PlataformaErros.saldoInsuficiente();
      }
      throw erro;
    }
  }
}
