import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { capacidades } from '../../../../../test/falsos/provedores.falsos';
import {
  type RespostaFalsa,
  RegistroChamadasMemoria,
  ServidorHttpFalso,
} from '../../../../../test/falsos/servidor-http-falso';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { esquemaSms24h, esquemaSvn } from '../configuracao/configuracao-provedores';
import { ClienteHttpProvedor } from '../http/cliente-http-provedor';
import { SmsActivateAdaptador } from './sms-activate.adaptador';

const CHAVE = 'chave-super-secreta';
const tempos = { timeoutMs: 2000, compraTimeoutMs: 2000 };

describe('SmsActivateAdaptador (sms24h e SVN) contra fornecedor falso', () => {
  const servidor = new ServidorHttpFalso();
  let url: string;
  let registro: RegistroChamadasMemoria;

  beforeAll(async () => {
    url = await servidor.iniciar();
  });

  afterAll(async () => {
    await servidor.parar();
  });

  beforeEach(() => {
    registro = new RegistroChamadasMemoria();
    servidor.recebidas.length = 0;
  });

  const responder = (porAcao: Record<string, RespostaFalsa | string>): void => {
    servidor.rota = (req) => {
      const resposta = porAcao[req.consulta.get('action') ?? ''];
      if (resposta === undefined) return { status: 200, corpo: 'BAD_ACTION' };
      return typeof resposta === 'string' ? { corpo: resposta } : resposta;
    };
  };

  const sms24h = (mudancas: Record<string, unknown> = {}): SmsActivateAdaptador =>
    new SmsActivateAdaptador(
      'SMS24H',
      esquemaSms24h.parse({ urlBase: url, ...mudancas }),
      CHAVE,
      capacidades(),
      new ClienteHttpProvedor('SMS24H', registro),
      tempos,
    );
  const svn = (mudancas: Record<string, unknown> = {}): SmsActivateAdaptador =>
    new SmsActivateAdaptador(
      'SVN',
      esquemaSvn.parse({ urlBase: url, ...mudancas }),
      CHAVE,
      capacidades({ moeda: 'USD' }),
      new ClienteHttpProvedor('SVN', registro),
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

  it('sms24h: oferta no formato preço → quantidade pega o menor preço com estoque', async () => {
    responder({
      getPrices: { corpo: { '73': { wa: { '4.5': 0, '5.10': 3, '6': '2', 'x,y': 9 } } } },
    });
    const oferta = await sms24h().consultarOferta();
    expect(oferta).toEqual({
      disponivel: true,
      quantidade: 5,
      custo: Dinheiro.deCentavos(510n),
      custoPremium: null,
      taxaDeclarada: null,
    });
    const req = servidor.recebidas[0];
    expect(req?.consulta.get('api_key')).toBe(CHAVE);
    expect(req?.consulta.get('service')).toBe('wa');
    expect(req?.consulta.get('country')).toBe('73');
    expect(req?.consulta.has('lang')).toBe(false);
    expect(registro.texto()).not.toContain(CHAVE);
    expect(registro.linhas[0]?.dados).toMatchObject({
      provedor: 'SMS24H',
      operacao: 'oferta',
      status: 200,
    });
  });

  it.each([
    ['serviço ausente', { '73': {} }],
    ['país ausente', { '1': { wa: { '5': 3 } } }],
    ['lista vazia do PHP', []],
    ['país com lista vazia', { '73': [] }],
    ['estoque zerado em todos os preços', { '73': { wa: { '4.5': 0, '6': '0' } } }],
    ['serviço sem preços', { '73': { wa: {} } }],
  ])('sms24h: %s = indisponível, sem erro', async (_caso, corpo) => {
    responder({ getPrices: { corpo } });
    expect(await sms24h().consultarOferta()).toMatchObject({ disponivel: false, quantidade: 0 });
    expect(registro.texto()).not.toContain('resposta de erro do provedor');
  });

  it('sms24h: aceita o formato custo/contagem do sms-activate', async () => {
    responder({ getPrices: { corpo: { '73': { wa: { cost: 5, count: 12 } } } } });
    expect(await sms24h().consultarOferta()).toEqual({
      disponivel: true,
      quantidade: 12,
      custo: Dinheiro.deCentavos(500n),
      custoPremium: null,
      taxaDeclarada: null,
    });
  });

  it('SVN: aceita o formato preço → quantidade', async () => {
    responder({ getPrices: { corpo: { '73': { wa: { '0.20': 4 } } } } });
    expect(await svn().consultarOferta()).toMatchObject({
      disponivel: true,
      quantidade: 4,
      custo: Dinheiro.deCentavos(20n, 'USD'),
    });
  });

  it('formato estranho = resposta desconhecida, com a forma (sem valores) no log', async () => {
    responder({ getPrices: 'texto solto' });
    expect(await categoria(sms24h().consultarOferta())).toBe('RESPOSTA_DESCONHECIDA');
    expect(registro.texto()).toContain('getPrices nao-json');

    responder({ getPrices: { corpo: { '73': { wa: { cost: 1 } } } } });
    expect(await categoria(svn().consultarOferta())).toBe('RESPOSTA_DESCONHECIDA');
    expect(registro.texto()).toContain('getPrices servico objeto(cost)');

    responder({ getPrices: { corpo: { '73': { wa: { preco: { valor: 777 } } } } } });
    expect(await categoria(sms24h().consultarOferta())).toBe('RESPOSTA_DESCONHECIDA');
    expect(registro.texto()).toContain('getPrices servico objeto(preco)');
    expect(registro.texto()).not.toContain('777');

    responder({ getPrices: { corpo: { '73': 'wa' } } });
    expect(await categoria(sms24h().consultarOferta())).toBe('RESPOSTA_DESCONHECIDA');
    expect(registro.texto()).toContain('getPrices pais string');
  });

  it('SVN: oferta custo/contagem em dólar com taxa declarada e lang=en', async () => {
    responder({
      getPrices: { corpo: { '73': { wa: { cost: '0.155', count: 42 } } } },
      getServicesAndCostWithStatistics: {
        corpo: [
          { id: 'tg', deliverability: 10 },
          { id: 'wa', deliverability: '87.5' },
        ],
      },
    });
    expect(await svn().consultarOferta()).toEqual({
      disponivel: true,
      quantidade: 42,
      custo: Dinheiro.deCentavos(16n, 'USD'),
      custoPremium: null,
      taxaDeclarada: 87.5,
    });
    expect(servidor.recebidas[0]?.consulta.get('lang')).toBe('en');
  });

  it.each([
    [{ corpo: 'ERROR_SQL' }],
    [{ corpo: 'não é json' }],
    [{ corpo: [{ id: 'wa', deliverability: 150 }] }],
    [{ corpo: [{ id: 'wa' }] }],
    [{ corpo: [] }],
  ])('SVN: estatística ruim não derruba a oferta (%#)', async (estatistica) => {
    responder({
      getPrices: { corpo: { '73': { wa: { cost: 1, count: 0 } } } },
      getServicesAndCostWithStatistics: estatistica,
    });
    expect(await svn().consultarOferta()).toMatchObject({ disponivel: false, taxaDeclarada: null });
  });

  it('compra em texto (sms24h) sem maxPrice', async () => {
    responder({ getNumber: 'ACCESS_NUMBER:12345:5511987654321' });
    const comprado = await sms24h().comprarNumero({
      idTentativa: 't',
      premium: false,
      custoMaximo: Dinheiro.deCentavos(500n),
    });
    expect(comprado).toEqual({
      referenciaExterna: '12345',
      numeroTelefone: '+5511987654321',
      operadora: null,
      custo: null,
    });
    expect(servidor.recebidas[0]?.consulta.has('maxPrice')).toBe(false);
    expect(registro.texto()).not.toContain('5511987654321');
  });

  it('compra JSON (SVN) com maxPrice e custo informado', async () => {
    responder({
      getNumberV2: {
        corpo: {
          activationId: 999,
          phoneNumber: 5511912345678,
          activationCost: '0.18',
          activationOperator: 'claro',
        },
      },
    });
    const comprado = await svn().comprarNumero({
      idTentativa: 't',
      premium: false,
      custoMaximo: Dinheiro.deCentavos(205n, 'USD'),
    });
    expect(comprado).toEqual({
      referenciaExterna: '999',
      numeroTelefone: '+5511912345678',
      operadora: 'claro',
      custo: Dinheiro.deCentavos(18n, 'USD'),
    });
    expect(servidor.recebidas[0]?.consulta.get('maxPrice')).toBe('2.05');

    responder({ getNumberV2: { corpo: { activationId: 1, phoneNumber: '5511912345678' } } });
    expect(
      await svn().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }),
    ).toMatchObject({ custo: null, operadora: null });
    expect(servidor.recebidas.at(-1)?.consulta.has('maxPrice')).toBe(false);

    // Custo em outra moeda (rublo) não vale; em dólar (840) vale.
    const comMoeda = (currency: number) => ({
      getNumberV2: {
        corpo: { activationId: 2, phoneNumber: '5511912345678', activationCost: 12, currency },
      },
    });
    responder(comMoeda(643));
    expect(
      await svn().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }),
    ).toMatchObject({ custo: null });
    responder(comMoeda(840));
    expect(
      await svn().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }),
    ).toMatchObject({ custo: Dinheiro.deCentavos(1200n, 'USD') });
  });

  it.each([
    ['NO_NUMBERS', 'SEM_NUMERO'],
    ['NO_BALANCE', 'SEM_SALDO'],
    ['BAD_KEY', 'CREDENCIAL_INVALIDA'],
    ['WRONG_MAX_PRICE:1.50', 'SEM_NUMERO'],
    ['REQUEST_LIMIT', 'LIMITE'],
    ['ERROR_SQL', 'INDISPONIVEL'],
    ['BAD_SERVICE', 'RESPOSTA_DESCONHECIDA'],
    ['ACCESS_NUMBER:1:123', 'RESPOSTA_DESCONHECIDA'],
    ['ACCESS_NUMBER::5511987654321', 'RESPOSTA_DESCONHECIDA'],
    ['QUALQUER', 'RESPOSTA_DESCONHECIDA'],
  ])('compra recusada com %s vira %s', async (texto, esperada) => {
    responder({ getNumber: texto });
    expect(
      await categoria(
        sms24h().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }),
      ),
    ).toBe(esperada);
  });

  it('compra JSON inválida é resposta desconhecida', async () => {
    responder({ getNumberV2: { corpo: { activationId: 1, phoneNumber: '12' } } });
    expect(
      await categoria(svn().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null })),
    ).toBe('RESPOSTA_DESCONHECIDA');
  });

  it.each([
    [{ status: 401, corpo: '' }, 'CREDENCIAL_INVALIDA'],
    [{ status: 429, corpo: '' }, 'LIMITE'],
    [{ status: 503, corpo: '' }, 'INDISPONIVEL'],
    [{ status: 404, corpo: '' }, 'RESPOSTA_DESCONHECIDA'],
  ])('HTTP de erro %# vira categoria', async (resposta, esperada) => {
    servidor.rota = () => resposta;
    expect(await categoria(sms24h().consultarSaldo())).toBe(esperada);
  });

  it.each([
    ['STATUS_WAIT_CODE', { tipo: 'AGUARDANDO_CODIGO' }],
    ['STATUS_WAIT_RESEND', { tipo: 'AGUARDANDO_CODIGO' }],
    ['STATUS_OK:123456', { tipo: 'CODIGO_RECEBIDO', codigo: '123456', textoSms: null }],
    ['STATUS_WAIT_RETRY:654321', { tipo: 'CODIGO_RECEBIDO', codigo: '654321', textoSms: null }],
    ['STATUS_CANCEL', { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
    ['NO_ACTIVATION', { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
    ['NO_ATIVATION', { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
  ])('estado %s', async (texto, esperado) => {
    responder({ getStatus: texto });
    expect(await sms24h().consultarEstado('42')).toEqual(esperado);
    expect(servidor.recebidas[0]?.consulta.get('id')).toBe('42');
  });

  it('estado desconhecido ou código vazio não vaza o texto para o log', async () => {
    responder({ getStatus: 'STATUS_OK:' });
    expect(await categoria(sms24h().consultarEstado('1'))).toBe('RESPOSTA_DESCONHECIDA');
    responder({ getStatus: 'STATUS_NOVO:123987' });
    expect(await categoria(sms24h().consultarEstado('1'))).toBe('RESPOSTA_DESCONHECIDA');
    expect(registro.texto()).not.toContain('123987');
  });

  it('novo SMS, conclusão e cancelamento por setStatus', async () => {
    responder({ setStatus: 'ACCESS_RETRY_GET' });
    await sms24h().pedirNovoSms('1');
    expect(servidor.recebidas[0]?.consulta.get('status')).toBe('3');
    responder({ setStatus: 'ACCESS_ACTIVATION' });
    await sms24h().concluir('1');
    responder({ setStatus: 'NO_ACTIVATION' });
    await sms24h().concluir('1');
    expect(await sms24h().cancelar('1')).toBe('CANCELADA');
    responder({ setStatus: 'ACCESS_CANCEL' });
    expect(await sms24h().cancelar('1')).toBe('CANCELADA');
    responder({ setStatus: 'EARLY_CANCEL_DENIED' });
    expect(await sms24h().cancelar('1')).toBe('AINDA_NAO_PERMITIDO');
    responder({ setStatus: 'CANNOT_BEFORE_2_MIN' });
    expect(await sms24h().cancelar('1')).toBe('AINDA_NAO_PERMITIDO');
    responder({ setStatus: 'ACCESS_READY' });
    expect(await categoria(sms24h().cancelar('1'))).toBe('RESPOSTA_DESCONHECIDA');
    expect(await categoria(sms24h().pedirNovoSms('1'))).toBe('RESPOSTA_DESCONHECIDA');
    expect(servidor.recebidas.at(-1)?.consulta.get('status')).toBe('3');
  });

  it('saldo com ou sem prefixo, arredondado para baixo', async () => {
    responder({ getBalance: 'ACCESS_BALANCE:463.029' });
    expect(await sms24h().consultarSaldo()).toEqual(Dinheiro.deCentavos(46302n));
    responder({ getBalance: '12.5' });
    expect(await svn().consultarSaldo()).toEqual(Dinheiro.deCentavos(1250n, 'USD'));
    responder({ getBalance: 'ACCESS_BALANCE:abc' });
    expect(await categoria(sms24h().consultarSaldo())).toBe('RESPOSTA_DESCONHECIDA');
  });

  it('tempo esgotado e falha de rede viram INDISPONIVEL', async () => {
    servidor.rota = () => ({ corpo: 'ACCESS_BALANCE:1', atrasoMs: 500 });
    const lento = new SmsActivateAdaptador(
      'SMS24H',
      esquemaSms24h.parse({ urlBase: url }),
      CHAVE,
      capacidades(),
      new ClienteHttpProvedor('SMS24H', registro),
      { timeoutMs: 50, compraTimeoutMs: 50 },
    );
    const erro = await lento.consultarSaldo().catch((falha: unknown) => falha);
    expect(erro).toBeInstanceOf(ErroProvedor);
    expect(erro).toMatchObject({ categoria: 'INDISPONIVEL', tempoEsgotado: true });

    const semServidor = new SmsActivateAdaptador(
      'SMS24H',
      esquemaSms24h.parse({ urlBase: 'http://127.0.0.1:9/stubs' }),
      CHAVE,
      capacidades(),
      new ClienteHttpProvedor('SMS24H', registro),
      tempos,
    );
    expect(await semServidor.consultarSaldo().catch((falha: unknown) => falha)).toMatchObject({
      categoria: 'INDISPONIVEL',
      tempoEsgotado: false,
    });
    expect(registro.texto()).not.toContain(CHAVE);
    expect(sms24h().capacidades().moeda).toBe('BRL');
  });
});
