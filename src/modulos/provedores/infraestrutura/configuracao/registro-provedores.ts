import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../../aplicacao/portas/opcoes-provedores';
import type {
  CapacidadesProvedor,
  ProvedorNumerosPorta,
} from '../../aplicacao/portas/provedor-numeros.porta';
import type { RegistroProvedoresPorta } from '../../aplicacao/portas/registro-provedores.porta';
import { contextoCredencial } from '../../aplicacao/casos-de-uso/configurar-provedor.caso-de-uso';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { ErroProvedor } from '../../dominio/erro-provedor';
import type { Provedor } from '../../dominio/provedor.entidade';
import { ChipSmsAdaptador } from '../adaptadores/chipsms.adaptador';
import { OnlineSimAdaptador } from '../adaptadores/onlinesim.adaptador';
import {
  ARMAZENAMENTO_SIMULADO,
  type ArmazenamentoSimulado,
  type OpcoesSimulado,
  SimuladoAdaptador,
} from '../adaptadores/simulado.adaptador';
import { SmsActivateAdaptador } from '../adaptadores/sms-activate.adaptador';
import type { TemposChamada } from '../adaptadores/tempos-chamada';
import { ClienteHttpProvedor } from '../http/cliente-http-provedor';
import {
  capacidadesDe,
  esquemaChipSms,
  esquemaOnlineSim,
  esquemaSms24h,
  esquemaSvn,
  validarConfiguracao,
} from './configuracao-provedores';

export const OPCOES_ADAPTADORES = Symbol('OPCOES_ADAPTADORES');

export interface OpcoesAdaptadores {
  tempos: TemposChamada;
  simulado: Omit<OpcoesSimulado, 'compraTimeoutMs'>;
}

interface AdaptadorEmCache {
  versao: string;
  adaptador: ProvedorNumerosPorta;
}

/**
 * Monta o adaptador de cada provedor a partir da linha de `provedores`: decifra a credencial
 * (contexto amarrado ao código) e lê a configuração pelo esquema do protocolo. Reaproveita o
 * adaptador enquanto credencial e configuração não mudarem.
 */
@Injectable()
export class RegistroProvedores implements RegistroProvedoresPorta {
  private readonly cache = new Map<CodigoProvedor, AdaptadorEmCache>();

  constructor(
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
    @Inject(OPCOES_ADAPTADORES) private readonly opcoesAdaptadores: OpcoesAdaptadores,
    @Inject(ARMAZENAMENTO_SIMULADO) private readonly armazenamentoSimulado: ArmazenamentoSimulado,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RegistroProvedores.name);
  }

  disponivelNoAmbiente(codigo: CodigoProvedor): boolean {
    return !(codigo === 'SIMULADO' && this.opcoes.producao);
  }

  capacidadesDe(
    codigo: CodigoProvedor,
    configuracao: Record<string, unknown>,
  ): CapacidadesProvedor {
    return capacidadesDe(codigo, configuracao);
  }

  adaptadorPara(provedor: Provedor): ProvedorNumerosPorta {
    const { codigo, credencialCifrada, configuracao } = provedor.dados;
    const versao = `${credencialCifrada ?? ''}|${JSON.stringify(configuracao)}`;
    const existente = this.cache.get(codigo);
    if (existente?.versao === versao) return existente.adaptador;
    const adaptador = this.montar(provedor);
    this.cache.set(codigo, { versao, adaptador });
    return adaptador;
  }

  private montar(provedor: Provedor): ProvedorNumerosPorta {
    const { codigo, configuracao, credencialCifrada } = provedor.dados;
    const caps = this.capacidadesDe(codigo, configuracao);
    const { tempos } = this.opcoesAdaptadores;
    const producao = this.opcoes.producao;

    if (codigo === 'SIMULADO') {
      if (producao) return new AdaptadorIndisponivel(codigo, caps);
      return new SimuladoAdaptador(caps, this.armazenamentoSimulado, this.relogio, {
        ...this.opcoesAdaptadores.simulado,
        compraTimeoutMs: tempos.compraTimeoutMs,
      });
    }
    // Sem credencial ou com configuração que deixou de valer (ex.: HTTP em produção).
    if (credencialCifrada === null || !validarConfiguracao(codigo, configuracao, producao).valida) {
      return new AdaptadorIndisponivel(codigo, caps);
    }
    const credencial = this.cifrador.decifrar(credencialCifrada, contextoCredencial(codigo));
    const http = new ClienteHttpProvedor(codigo, this.logger);
    switch (codigo) {
      case 'SMS24H':
        return new SmsActivateAdaptador(
          codigo,
          esquemaSms24h.parse(configuracao),
          credencial,
          caps,
          http,
          tempos,
        );
      case 'SVN':
        return new SmsActivateAdaptador(
          codigo,
          esquemaSvn.parse(configuracao),
          credencial,
          caps,
          http,
          tempos,
        );
      case 'CHIPSMS':
        return new ChipSmsAdaptador(
          esquemaChipSms.parse(configuracao),
          credencial,
          caps,
          http,
          tempos,
        );
      case 'ONLINESIM':
        return new OnlineSimAdaptador(
          esquemaOnlineSim.parse(configuracao),
          credencial,
          caps,
          http,
          tempos,
        );
    }
  }
}

/** Provedor sem credencial (ou Simulado em produção): toda chamada falha sem rede. */
class AdaptadorIndisponivel implements ProvedorNumerosPorta {
  constructor(
    readonly codigo: CodigoProvedor,
    private readonly caps: CapacidadesProvedor,
  ) {}

  capacidades(): CapacidadesProvedor {
    return this.caps;
  }

  consultarOferta(): Promise<never> {
    return this.falhar('oferta');
  }

  comprarNumero(): Promise<never> {
    return this.falhar('compra');
  }

  consultarEstado(): Promise<never> {
    return this.falhar('estado');
  }

  pedirNovoSms(): Promise<never> {
    return this.falhar('novo_sms');
  }

  concluir(): Promise<never> {
    return this.falhar('concluir');
  }

  cancelar(): Promise<never> {
    return this.falhar('cancelar');
  }

  consultarSaldo(): Promise<never> {
    return this.falhar('saldo');
  }

  private falhar(operacao: string): Promise<never> {
    return Promise.reject(
      new ErroProvedor({
        provedor: this.codigo,
        operacao,
        categoria: 'CREDENCIAL_INVALIDA',
        detalhe: 'sem credencial',
      }),
    );
  }
}
