import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { capacidades } from '../../../../../test/falsos/provedores.falsos';
import {
  type RespostaFalsa,
  RegistroChamadasMemoria,
  ServidorHttpFalso,
} from '../../../../../test/falsos/servidor-http-falso';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { esquemaChipSms } from '../configuracao/configuracao-provedores';
import { ClienteHttpProvedor } from '../http/cliente-http-provedor';
import { ChipSmsAdaptador } from './chipsms.adaptador';

const TOKEN = 'token-chipsms-secreto';
const ok = (data: unknown): RespostaFalsa => ({ corpo: { error: false, data } });
const recusa = (message: string): RespostaFalsa => ({
  status: 400,
  corpo: { error: true, message },
});

describe('ChipSmsAdaptador contra fornecedor falso', () => {
  const servidor = new ServidorHttpFalso();
  let url: string;
  let registro: RegistroChamadasMemoria;

  beforeAll(async () => {
    url = `${await servidor.iniciar()}/api/ext/`;
  });

  afterAll(async () => {
    await servidor.parar();
  });

  beforeEach(() => {
    registro = new RegistroChamadasMemoria();
    servidor.recebidas.length = 0;
  });

  const adaptador = (tempos = { timeoutMs: 2000, compraTimeoutMs: 2000 }): ChipSmsAdaptador =>
    new ChipSmsAdaptador(
      esquemaChipSms.parse({ urlBase: url }),
      TOKEN,
      capacidades({ suportaPremium: true }),
      new ClienteHttpProvedor('CHIPSMS', registro),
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

  it('oferta: menor preço comum e premium entre os servidores', async () => {
    servidor.rota = () =>
      ok([
        { code: 'tg', servidores: [{ prices: 1 }] },
        {
          code: 'wa',
          servidores: [
            { prices: ['4.5', 3.2], premiumPrices: 9 },
            { prices: '3.25', premiumPrices: ['7.10', 'x'] },
            { prices: null },
          ],
        },
      ]);
    expect(await adaptador().consultarOferta()).toEqual({
      disponivel: true,
      quantidade: null,
      custo: Dinheiro.deCentavos(320n),
      custoPremium: Dinheiro.deCentavos(710n),
      taxaDeclarada: null,
    });
    const req = servidor.recebidas[0];
    expect(req?.caminho).toBe('/api/ext/servicos');
    expect(req?.consulta.get('tipo')).toBe('chip');
    expect(req?.consulta.get('country')).toBe('73');
    expect(req?.cabecalhos.authorization).toBe(`Bearer ${TOKEN}`);
    expect(registro.texto()).not.toContain(TOKEN);
  });

  it('oferta: preço por país no formato da doc ({"73": 4.5})', async () => {
    servidor.rota = () =>
      ok([
        {
          code: 'wa',
          servidores: [
            { prices: { '73': 4.5, '1': 0.5 }, premiumPrices: { '73': 9.9 } },
            { prices: { '73': '3.80' }, premiumPrices: { '1': 2 } },
            { prices: { '1': 0.1 }, premiumPrices: null },
          ],
        },
      ]);
    expect(await adaptador().consultarOferta()).toEqual({
      disponivel: true,
      quantidade: null,
      custo: Dinheiro.deCentavos(380n),
      custoPremium: Dinheiro.deCentavos(990n),
      taxaDeclarada: null,
    });
  });

  it('oferta: sem preço para o país = indisponível', async () => {
    servidor.rota = () => ok([{ code: 'wa', servidores: [{ prices: { '1': 2 } }] }]);
    expect(await adaptador().consultarOferta()).toMatchObject({ disponivel: false });
  });

  it('oferta: lista dentro de data, serviço ausente e sem preço', async () => {
    servidor.rota = () => ok({ data: [{ code: 'wa', servidores: [{ prices: 0 }] }] });
    expect(await adaptador().consultarOferta()).toMatchObject({
      disponivel: false,
      custoPremium: null,
    });
    servidor.rota = () => ok([{ code: 'tg' }]);
    expect(await adaptador().consultarOferta()).toMatchObject({ disponivel: false, quantidade: 0 });
    servidor.rota = () => ok({ outra: 1 });
    expect(await categoria(adaptador().consultarOferta())).toBe('RESPOSTA_DESCONHECIDA');
  });

  it('compra com idempotency-key e premium', async () => {
    servidor.rota = () => ok({ compraId: 77, numero: '5511987654321', valor: '3.20' });
    const comprado = await adaptador().comprarNumero({
      idTentativa: 'tent-77',
      premium: true,
      custoMaximo: null,
    });
    expect(comprado).toEqual({
      referenciaExterna: '77',
      numeroTelefone: '+5511987654321',
      operadora: null,
      custo: Dinheiro.deCentavos(320n),
    });
    const req = servidor.recebidas[0];
    expect(req?.metodo).toBe('POST');
    expect(req?.cabecalhos['idempotency-key']).toBe('tent-77');
    expect(JSON.parse(req?.corpo ?? '{}')).toEqual({
      tipo: 'chip',
      servico: 'wa',
      pais: '73',
      chipPremium: true,
    });

    servidor.rota = () => ok({ compraId: 'a', numero: 5511987654321 });
    expect(
      (await adaptador().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }))
        .custo,
    ).toBeNull();
  });

  it('compra que estoura o tempo repete uma vez com a mesma chave', async () => {
    let chamadas = 0;
    servidor.rota = () => {
      chamadas += 1;
      return chamadas === 1
        ? { ...ok({ compraId: 1, numero: '5511987654321' }), atrasoMs: 300 }
        : ok({ compraId: 1, numero: '5511987654321' });
    };
    const comprado = await adaptador({ timeoutMs: 2000, compraTimeoutMs: 100 }).comprarNumero({
      idTentativa: 'tent-x',
      premium: false,
      custoMaximo: null,
    });
    expect(comprado.referenciaExterna).toBe('1');
    expect(servidor.recebidas.map((req) => req.cabecalhos['idempotency-key'])).toEqual([
      'tent-x',
      'tent-x',
    ]);
  });

  it.each([
    ['Saldo insuficiente', 'SEM_SALDO'],
    ['Serviço indisponível no momento', 'SEM_NUMERO'],
    ['Token inválido', 'CREDENCIAL_INVALIDA'],
    ['Algo diferente', 'RESPOSTA_DESCONHECIDA'],
  ])('compra recusada "%s" vira %s', async (mensagem, esperada) => {
    servidor.rota = () => recusa(mensagem);
    expect(
      await categoria(
        adaptador().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }),
      ),
    ).toBe(esperada);
  });

  it('compra sem número válido e corpo fora do envelope', async () => {
    servidor.rota = () => ok({ compraId: 1, numero: '12' });
    expect(
      await categoria(
        adaptador().comprarNumero({ idTentativa: 't', premium: false, custoMaximo: null }),
      ),
    ).toBe('RESPOSTA_DESCONHECIDA');
    servidor.rota = () => ({ corpo: 'html' });
    expect(await categoria(adaptador().consultarSaldo())).toBe('RESPOSTA_DESCONHECIDA');
    servidor.rota = () => ({ status: 401, corpo: '' });
    expect(await categoria(adaptador().consultarSaldo())).toBe('CREDENCIAL_INVALIDA');
  });

  it.each([
    [{ status: 'Aguardando código' }, { tipo: 'AGUARDANDO_CODIGO' }],
    [
      { status: 'Código recebido', codigo: ' 123456 ' },
      { tipo: 'CODIGO_RECEBIDO', codigo: '123456', textoSms: null },
    ],
    [
      { status: 'Concluído', codigo: '111' },
      { tipo: 'CODIGO_RECEBIDO', codigo: '111', textoSms: null },
    ],
    [{ status: 'Cancelado', codigo: null }, { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
    [{ status: 'Banido' }, { tipo: 'ENCERRADA_PELO_PROVEDOR' }],
  ])('estado %#', async (dados, esperado) => {
    servidor.rota = () => ok(dados);
    expect(await adaptador().consultarEstado('c/1')).toEqual(esperado);
    expect(servidor.recebidas[0]?.caminho).toBe('/api/ext/compras/c%2F1');
  });

  it('estado desconhecido, código recebido sem código e corpo inválido', async () => {
    for (const dados of [{ status: 'Novo' }, { status: 'Código recebido' }, { x: 1 }]) {
      servidor.rota = () => ok(dados);
      expect(await categoria(adaptador().consultarEstado('1'))).toBe('RESPOSTA_DESCONHECIDA');
    }
  });

  it.each([
    [ok(null), 'CANCELADA'],
    [recusa('Compra já cancelada'), 'CANCELADA'],
    [recusa('SMS já recebido, não é possível cancelar'), 'CODIGO_JA_RECEBIDO'],
    [recusa('Aguarde 3 minutos para cancelar'), 'AINDA_NAO_PERMITIDO'],
    [recusa('Limite diário de cancelamentos atingido'), 'NAO_CANCELAVEL'],
    [recusa('Você atingiu o limite de cancelamentos de hoje'), 'NAO_CANCELAVEL'],
  ])('cancelamento %#', async (resposta, esperado) => {
    servidor.rota = () => resposta;
    expect(await adaptador().cancelar('9')).toBe(esperado);
    expect(servidor.recebidas[0]?.caminho).toBe('/api/ext/compras/9/cancelar');
  });

  it('cancelamento recusado sem motivo conhecido e falha HTTP sobem como erro', async () => {
    servidor.rota = () => recusa('Saldo insuficiente');
    expect(await categoria(adaptador().cancelar('9'))).toBe('SEM_SALDO');
    servidor.rota = () => ({ status: 500, corpo: '' });
    expect(await categoria(adaptador().cancelar('9'))).toBe('INDISPONIVEL');
  });

  it('sem novo SMS; conclusão é local; saldo', async () => {
    expect(await categoria(adaptador().pedirNovoSms())).toBe('RESPOSTA_DESCONHECIDA');
    await expect(adaptador().concluir()).resolves.toBeUndefined();
    servidor.rota = () => ok({ saldo: '150.999' });
    expect(await adaptador().consultarSaldo()).toEqual(Dinheiro.deCentavos(15099n));
    servidor.rota = () => ok({ saldo: 'muito' });
    expect(await categoria(adaptador().consultarSaldo())).toBe('RESPOSTA_DESCONHECIDA');
    expect(adaptador().capacidades().suportaPremium).toBe(true);
    expect(servidor.recebidas.length).toBe(2);
  });
});
