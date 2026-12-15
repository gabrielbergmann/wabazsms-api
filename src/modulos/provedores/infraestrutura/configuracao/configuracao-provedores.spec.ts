import { describe, expect, it, jest } from '@jest/globals';
import { PinoLogger } from 'nestjs-pino';
import {
  CifradorFalso,
  opcoesProvedores,
  provedor,
  RelogioFalso,
} from '../../../../../test/falsos/provedores.falsos';
import type { ArmazenamentoSimulado } from '../adaptadores/simulado.adaptador';
import { ChipSmsAdaptador } from '../adaptadores/chipsms.adaptador';
import { OnlineSimAdaptador } from '../adaptadores/onlinesim.adaptador';
import { SimuladoAdaptador } from '../adaptadores/simulado.adaptador';
import { SmsActivateAdaptador } from '../adaptadores/sms-activate.adaptador';
import { capacidadesDe, validarConfiguracao } from './configuracao-provedores';
import { RegistroProvedores } from './registro-provedores';
import { ValidadorConfiguracaoZod } from './validador-configuracao.zod';

const armazenamento: ArmazenamentoSimulado = {
  gravar: () => Promise.resolve(),
  ler: () => Promise.resolve(null),
};

describe('configuração dos provedores', () => {
  it('aplica os padrões de cada protocolo', () => {
    expect(validarConfiguracao('SVN', {}, true)).toEqual({
      valida: true,
      configuracao: expect.objectContaining({
        urlBase: 'https://sms-verification-number.com/stubs/handler_api',
        lang: 'en',
        enviaPrecoMaximo: true,
        custoNovoSmsPercentual: 10,
        formatoPrecos: 'CUSTO_CONTAGEM',
      }),
    });
    expect(validarConfiguracao('SMS24H', {}, false)).toMatchObject({
      configuracao: { compraJson: false, custoNovoSmsPercentual: 0, pais: 73 },
    });
    expect(validarConfiguracao('ONLINESIM', {}, false)).toMatchObject({
      configuracao: { limiteConsultasPorMinuto: 200 },
    });
    expect(validarConfiguracao('SIMULADO', {}, true)).toMatchObject({ valida: true });
  });

  it('recusa chave desconhecida, tipo errado e HTTP em produção, listando os campos', () => {
    expect(
      validarConfiguracao(
        'CHIPSMS',
        { extra: 1, outra: 2, pais: 'BR', intervaloConsultaSegundos: 0 },
        false,
      ),
    ).toEqual({ valida: false, campos: ['extra', 'intervaloConsultaSegundos', 'outra', 'pais'] });
    expect(validarConfiguracao('SVN', { lang: 'ru' }, false)).toEqual({
      valida: false,
      campos: ['lang'],
    });
    expect(validarConfiguracao('SMS24H', { urlBase: 'http://localhost:9' }, true)).toEqual({
      valida: false,
      campos: ['urlBase'],
    });
    expect(validarConfiguracao('SMS24H', { urlBase: 'http://localhost:9' }, false).valida).toBe(
      true,
    );
  });

  it('capacidades pela configuração e padrões quando a guardada deixou de valer', () => {
    expect(capacidadesDe('CHIPSMS', { intervaloConsultaSegundos: 20 })).toEqual({
      suportaNovoSms: false,
      suportaPremium: true,
      recebeWebhook: true,
      cancelamentoMinimoSegundos: 180,
      janelaMaximaSegundos: 1200,
      intervaloConsultaSegundos: 20,
      custoNovoSmsPercentual: 0,
      limiteConsultasPorMinuto: 300,
      moeda: 'BRL',
    });
    expect(capacidadesDe('SVN', { chaveVelha: true })).toMatchObject({
      intervaloConsultaSegundos: 5,
      custoNovoSmsPercentual: 10,
      moeda: 'USD',
    });
    expect(capacidadesDe('SIMULADO', {})).toMatchObject({
      limiteConsultasPorMinuto: null,
      intervaloConsultaSegundos: 2,
    });
  });

  it('validador: normaliza juntando mudanças; OnlineSim ativa com o padrão Brasil/WhatsApp', () => {
    const validador = new ValidadorConfiguracaoZod(opcoesProvedores());
    expect(validador.normalizar('CHIPSMS', { servico: 'tg' }, { pais: 1 })).toMatchObject({
      servico: 'tg',
      pais: 1,
    });
    expect(() => validador.normalizar('CHIPSMS', {}, { xpto: 1 })).toThrow(
      'PROVEDORES_CONFIGURACAO_INVALIDA',
    );
    expect(validador.completaParaAtivar('ONLINESIM', {})).toBe(true);
    expect(validador.normalizar('ONLINESIM', {}, {})).toMatchObject({
      servico: 'whatsapp',
      pais: 55,
    });
    expect(validador.completaParaAtivar('ONLINESIM', { servico: 'whatsapp', pais: 55 })).toBe(true);
    expect(validador.completaParaAtivar('SVN', {})).toBe(true);
    expect(validador.completaParaAtivar('SVN', { lang: 'ru' })).toBe(false);
  });
});

describe('RegistroProvedores', () => {
  const montar = (producao = false): RegistroProvedores =>
    new RegistroProvedores(
      new CifradorFalso(),
      new RelogioFalso(),
      opcoesProvedores({ producao }),
      {
        tempos: { timeoutMs: 1000, compraTimeoutMs: 1000 },
        simulado: { atrasoCodigoSegundos: 1, comportamento: 'ENTREGA', custoCentavos: 100n },
      },
      armazenamento,
      new PinoLogger({ pinoHttp: { level: 'silent' } }),
    );

  it('monta o adaptador certo de cada protocolo e reaproveita enquanto nada muda', () => {
    const registro = montar();
    expect(registro.adaptadorPara(provedor('SMS24H'))).toBeInstanceOf(SmsActivateAdaptador);
    expect(registro.adaptadorPara(provedor('SVN'))).toBeInstanceOf(SmsActivateAdaptador);
    expect(registro.adaptadorPara(provedor('CHIPSMS'))).toBeInstanceOf(ChipSmsAdaptador);
    expect(registro.adaptadorPara(provedor('ONLINESIM'))).toBeInstanceOf(OnlineSimAdaptador);
    expect(registro.adaptadorPara(provedor('SIMULADO'))).toBeInstanceOf(SimuladoAdaptador);

    const primeiro = registro.adaptadorPara(provedor('SVN'));
    expect(registro.adaptadorPara(provedor('SVN'))).toBe(primeiro);
    expect(registro.adaptadorPara(provedor('SVN', { configuracao: { pais: 1 } }))).not.toBe(
      primeiro,
    );
    expect(registro.disponivelNoAmbiente('SIMULADO')).toBe(true);
    expect(registro.capacidadesDe('SVN', {}).moeda).toBe('USD');
  });

  it('sem credencial, configuração inválida ou Simulado em produção: toda chamada falha sem rede', async () => {
    const registro = montar(true);
    expect(registro.disponivelNoAmbiente('SIMULADO')).toBe(false);
    const espiaFetch = jest.spyOn(globalThis, 'fetch');
    for (const indisponivel of [
      registro.adaptadorPara(provedor('SVN', { credencialCifrada: null })),
      registro.adaptadorPara(provedor('SMS24H', { configuracao: { urlBase: 'http://x' } })),
      registro.adaptadorPara(provedor('SIMULADO')),
    ]) {
      expect(indisponivel.capacidades().cancelamentoMinimoSegundos).toBeGreaterThan(0);
      for (const chamada of [
        indisponivel.consultarOferta(),
        indisponivel.comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }),
        indisponivel.consultarEstado('r'),
        indisponivel.pedirNovoSms('r'),
        indisponivel.concluir('r'),
        indisponivel.cancelar('r'),
        indisponivel.consultarSaldo(),
      ]) {
        await expect(chamada).rejects.toMatchObject({ categoria: 'CREDENCIAL_INVALIDA' });
      }
    }
    expect(espiaFetch).not.toHaveBeenCalled();
  });

  it('credencial cifrada com outro contexto não decifra', () => {
    expect(() =>
      montar().adaptadorPara(
        provedor('CHIPSMS', { credencialCifrada: 'cifrado(provedores:credencial:SVN)x' }),
      ),
    ).toThrow('contexto errado');
  });
});
