import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { capacidades } from '../../../../../test/falsos/provedores.falsos';
import {
  type RespostaFalsa,
  RegistroChamadasMemoria,
  ServidorHttpFalso,
} from '../../../../../test/falsos/servidor-http-falso';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { esquemaOnlineSim } from '../configuracao/configuracao-provedores';
import { ClienteHttpProvedor } from '../http/cliente-http-provedor';
import { OnlineSimAdaptador } from './onlinesim.adaptador';

const CHAVE = 'chave-onlinesim-secreta';
const tempos = { timeoutMs: 2000, compraTimeoutMs: 2000 };

describe('OnlineSimAdaptador contra fornecedor falso', () => {
  const servidor = new ServidorHttpFalso();
  let url: string;
  let registro: RegistroChamadasMemoria;

  beforeAll(async () => {
    url = `${await servidor.iniciar()}/api`;
  });

  afterAll(async () => {
    await servidor.parar();
  });

  beforeEach(() => {
    registro = new RegistroChamadasMemoria();
    servidor.recebidas.length = 0;
  });

  /** Corpo JSON devolvido por método (`getState`, `getNum`...); ausente = HTTP 404. */
  const responder = (porMetodo: Record<string, unknown>): void => {
    servidor.rota = (req): RespostaFalsa => {
      const metodo = req.caminho.replace('/api/', '').replace('.php', '');
      const corpo = porMetodo[metodo];
      return corpo === undefined ? { status: 404, corpo: '' } : { corpo };
    };
  };
  const adaptador = (configuracao: Record<string, unknown> = { servico: 'whatsapp', pais: 55 }) =>
    new OnlineSimAdaptador(
      esquemaOnlineSim.parse({ urlBase: url, ...configuracao }),
      CHAVE,
      capacidades({ moeda: 'USD' }),
      new ClienteHttpProvedor('ONLINESIM', registro),
      tempos,
    );
  const categoria = async (promessa: Promise<unknown>): Promise<string> => {
    try {
      await promessa;
      return 'SEM_ERRO';
    } catch (erro) {
      if (erro instanceof ErroProvedor) return erro.categoria;
      throw erro;
    }
  };

  it('oferta pela chave service_<slug> ou pelo slug', async () => {
    responder({
      getNumbersStats: { services: { service_whatsapp: { count: 12, price: '0.2' } } },
    });
    expect(await adaptador().consultarOferta()).toEqual({
      disponivel: true,
      quantidade: 12,
      custo: Dinheiro.deCentavos(20n, 'USD'),
      custoPremium: null,
      taxaDeclarada: null,
    });
    const req = servidor.recebidas[0];
    expect(req?.consulta.get('country')).toBe('55');
    // Método público: vai sem a chave.
    expect(req?.cabecalhos.authorization).toBeUndefined();

    responder({ getNumbersStats: { services: { x: { slug: 'whatsapp', count: '0', price: 1 } } } });
    expect(await adaptador().consultarOferta()).toMatchObject({ disponivel: false, quantidade: 0 });
    responder({ getNumbersStats: { services: {} } });
    expect(await adaptador().consultarOferta()).toMatchObject({ disponivel: false });
    responder({ getNumbersStats: { services: { service_whatsapp: { count: 1.5, price: 1 } } } });
    expect(await categoria(adaptador().consultarOferta())).toBe('RESPOSTA_DESCONHECIDA');
    responder({ getNumbersStats: { lista: [] } });
    expect(await categoria(adaptador().consultarOferta())).toBe('RESPOSTA_DESCONHECIDA');
    expect(registro.texto()).not.toContain(CHAVE);
  });

  it('sem serviço e país configurados usa Brasil (55) e WhatsApp', async () => {
    responder({ getNumbersStats: { services: {} } });
    await adaptador({}).consultarOferta();
    expect(servidor.recebidas[0]?.consulta.get('country')).toBe('55');
    expect(servidor.recebidas[0]?.consulta.get('service')).toBe('whatsapp');
  });

  it('compra: getNum e depois getState para ler número e custo', async () => {
    responder({
      getNum: { response: 1, tzid: 555 },
      getState: [
        { tzid: 1, response: 'TZ_NUM_WAIT', number: '+5511900000000' },
        { tzid: 555, response: 'TZ_NUM_WAIT', number: '+5511987654321', sum: 0.25 },
      ],
    });
    expect(await adaptador().comprarNumero()).toEqual({
      referenciaExterna: '555',
      numeroTelefone: '+5511987654321',
      operadora: null,
      custo: Dinheiro.deCentavos(25n, 'USD'),
    });
    expect(servidor.recebidas[0]?.consulta.get('number')).toBe('1');

    responder({
      getNum: { response: '1', tzid: '9' },
      getState: [{ tzid: '9', response: 'TZ_NUM_WAIT', number: '5511987654321', sum: null }],
    });
    expect((await adaptador().comprarNumero()).custo).toBeNull();
  });

  it.each([
    [{ getNum: { response: 'NO_NUMBER' } }, 'SEM_NUMERO'],
    [{ getNum: { response: 'WARNING_LOW_BALANCE' } }, 'SEM_SALDO'],
    [{ getNum: { response: 'ERROR_WRONG_KEY' } }, 'CREDENCIAL_INVALIDA'],
    [{ getNum: { response: 'TRY_AGAIN_LATER' } }, 'LIMITE'],
    [{ getNum: { response: 'OUTRO' } }, 'RESPOSTA_DESCONHECIDA'],
    [{ getNum: { response: 1 } }, 'RESPOSTA_DESCONHECIDA'],
    [{ getNum: 'texto' }, 'RESPOSTA_DESCONHECIDA'],
    [{ getNum: { response: 1, tzid: 2 }, getState: [] }, 'RESPOSTA_DESCONHECIDA'],
    [
      { getNum: { response: 1, tzid: 2 }, getState: { response: 'ERROR_NO_OPERATIONS' } },
      'RESPOSTA_DESCONHECIDA',
    ],
    [{ getNum: { response: 1, tzid: 2 }, getState: [{ x: 1 }] }, 'RESPOSTA_DESCONHECIDA'],
  ])('compra recusada %# vira categoria', async (respostas, esperada) => {
    responder(respostas);
    expect(await categoria(adaptador().comprarNumero())).toBe(esperada);
  });

  it.each([
    [
      [{ tzid: 7, response: 'TZ_NUM_ANSWER', msg: ' 123456 ' }],
      { tipo: 'CODIGO_RECEBIDO', codigo: '123456', textoSms: null },
    ],
    [[{ tzid: 7, response: 'TZ_NUM_WAIT', msg: '' }], { tipo: 'AGUARDANDO_CODIGO' }],
    [[{ tzid: 7, response: 'TZ_INPOOL', msg: false }], { tipo: 'AGUARDANDO_CODIGO' }],
    [[{ tzid: 7, response: 'TZ_NUM_ANSWER', msg: [] }], { tipo: 'AGUARDANDO_CODIGO' }],
    [[{ tzid: 7, response: 'TZ_OVER_EMPTY' }], { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
    [[{ tzid: 8, response: 'TZ_NUM_WAIT' }], { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
    [{ response: 'ERROR_NO_OPERATIONS' }, { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
    ['"ERROR_WRONG_TZID"', { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
  ])('estado %#', async (corpo, esperado) => {
    responder({ getState: corpo });
    expect(await adaptador().consultarEstado('7')).toEqual(esperado);
    expect(servidor.recebidas[0]?.consulta.get('message_to_code')).toBe('1');
  });

  it('estado desconhecido, erro de conta e corpo sem JSON', async () => {
    responder({ getState: [{ tzid: 7, response: 'TZ_NOVO' }] });
    expect(await adaptador().consultarEstado('7')).toEqual({ tipo: 'AGUARDANDO_CODIGO' });
    responder({ getState: [{ tzid: 7, response: 'OUTRA_COISA' }] });
    expect(await categoria(adaptador().consultarEstado('7'))).toBe('RESPOSTA_DESCONHECIDA');
    responder({ getState: { response: 'ACCOUNT_BLOCKED' } });
    expect(await categoria(adaptador().consultarEstado('7'))).toBe('CREDENCIAL_INVALIDA');
    responder({ getState: { outra: 1 } });
    expect(await categoria(adaptador().consultarEstado('7'))).toBe('RESPOSTA_DESCONHECIDA');
    servidor.rota = () => ({ corpo: 'nada de json' });
    expect(await categoria(adaptador().consultarEstado('7'))).toBe('RESPOSTA_DESCONHECIDA');
    servidor.rota = () => ({ status: 400, corpo: '{}' });
    expect(await categoria(adaptador().consultarEstado('7'))).toBe('RESPOSTA_DESCONHECIDA');
    servidor.rota = () => ({ status: 429, corpo: '{}' });
    expect(await categoria(adaptador().consultarEstado('7'))).toBe('LIMITE');
  });

  it.each([
    [{ response: 1 }, 'CANCELADA'],
    [{ response: 'ERROR_NO_OPERATIONS' }, 'CANCELADA'],
    [{ response: 'NO_COMPLETE_TZID' }, 'AINDA_NAO_PERMITIDO'],
    ['0', 'CODIGO_JA_RECEBIDO'],
    [0, 'CODIGO_JA_RECEBIDO'],
  ])('cancelamento %#', async (corpo, esperado) => {
    responder({ setOperationOk: corpo });
    expect(await adaptador().cancelar('7')).toBe(esperado);
    expect(servidor.recebidas[0]?.consulta.get('ban')).toBe('1');
  });

  it('cancelamento e conclusão com erro; conclusão aceita operação encerrada', async () => {
    responder({ setOperationOk: { response: 'TRY_AGAIN_LATER' } });
    expect(await categoria(adaptador().cancelar('7'))).toBe('LIMITE');
    expect(await categoria(adaptador().concluir('7'))).toBe('LIMITE');
    responder({ setOperationOk: { response: 'OUTRO_ERRO' } });
    expect(await categoria(adaptador().cancelar('7'))).toBe('RESPOSTA_DESCONHECIDA');
    responder({ setOperationOk: { response: 'X' } });
    expect(await categoria(adaptador().concluir('7'))).toBe('RESPOSTA_DESCONHECIDA');
    responder({ setOperationOk: { response: 1 } });
    await adaptador().concluir('7');
    expect(servidor.recebidas.at(-1)?.consulta.has('ban')).toBe(false);
    responder({ setOperationOk: { response: 'ERROR_WRONG_TZID' } });
    await adaptador().concluir('7');
    expect(await categoria(adaptador().pedirNovoSms())).toBe('RESPOSTA_DESCONHECIDA');
  });

  it('saldo líquido do valor congelado', async () => {
    responder({ getBalance: { response: 1, balance: '10.509', zbalance: 0.5 } });
    expect(await adaptador().consultarSaldo()).toEqual(Dinheiro.deCentavos(1000n, 'USD'));
    expect(servidor.recebidas.at(-1)?.cabecalhos.authorization).toBe(`Bearer ${CHAVE}`);
    responder({ getBalance: { response: '1', balance: 3 } });
    expect(await adaptador().consultarSaldo()).toEqual(Dinheiro.deCentavos(300n, 'USD'));
    responder({ getBalance: { response: 1, balance: 'x' } });
    expect(await categoria(adaptador().consultarSaldo())).toBe('RESPOSTA_DESCONHECIDA');
    responder({ getBalance: { response: 1, balance: 3, zbalance: 'x' } });
    expect(await categoria(adaptador().consultarSaldo())).toBe('RESPOSTA_DESCONHECIDA');
    responder({ getBalance: { response: 'ERROR_WRONG_KEY' } });
    expect(await categoria(adaptador().consultarSaldo())).toBe('CREDENCIAL_INVALIDA');
    responder({ getBalance: { response: 'OUTRO_ERRO' } });
    expect(await categoria(adaptador().consultarSaldo())).toBe('RESPOSTA_DESCONHECIDA');
    expect(adaptador().capacidades().moeda).toBe('USD');
  });
});
