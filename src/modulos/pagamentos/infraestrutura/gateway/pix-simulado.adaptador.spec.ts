import { beforeEach, describe, expect, it } from '@jest/globals';
import { RelogioFalso } from '../../../../../test/falsos/provedores.falsos';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import {
  type ArmazenamentoPixSimulado,
  type CobrancaSimulada,
  PixSimuladoAdaptador,
} from './pix-simulado.adaptador';

class ArmazenamentoMemoria implements ArmazenamentoPixSimulado {
  readonly dados = new Map<string, CobrancaSimulada>();

  gravar(referencia: string, cobranca: CobrancaSimulada): Promise<void> {
    this.dados.set(referencia, cobranca);
    return Promise.resolve();
  }

  ler(referencia: string): Promise<CobrancaSimulada | null> {
    return Promise.resolve(this.dados.get(referencia) ?? null);
  }
}

const COBRANCA = {
  recargaId: 'rec-1',
  valor: Dinheiro.deCentavos(5000n),
  emailPagador: 'u1@exemplo.dev',
  descricao: 'Recarga WabazSMS',
};

describe('PixSimuladoAdaptador (ADR-010)', () => {
  let armazenamento: ArmazenamentoMemoria;
  let relogio: RelogioFalso;
  let adaptador: PixSimuladoAdaptador;

  beforeEach(() => {
    armazenamento = new ArmazenamentoMemoria();
    relogio = new RelogioFalso();
    adaptador = new PixSimuladoAdaptador(armazenamento, relogio, 1800);
  });

  it('cria a cobrança simulada, idempotente pela recarga', async () => {
    const criada = await adaptador.criarCobranca(COBRANCA);
    expect(criada).toEqual({
      referenciaGateway: 'SIM-rec-1',
      pagamentoGatewayId: null,
      copiaECola: 'PIX-SIMULADO-rec-1',
      qrCodeBase64: null,
      linkPagamento: null,
      expiraEm: new Date(relogio.agora().getTime() + 1_800_000),
      situacao: 'AGUARDANDO',
      situacaoGateway: 'simulado/aguardando',
    });
    relogio.avancarSegundos(60);
    expect((await adaptador.criarCobranca(COBRANCA)).expiraEm).toEqual(criada.expiraEm);
    expect(armazenamento.dados.size).toBe(1);
  });

  it('consulta aguardando, paga com o valor pedido e expirada', async () => {
    await adaptador.criarCobranca(COBRANCA);
    expect(await adaptador.consultarCobranca('SIM-rec-1')).toEqual({
      situacao: 'AGUARDANDO',
      valorPago: null,
      recargaId: 'rec-1',
      detalhe: 'simulado/aguardando',
    });
    expect(await adaptador.pagar('SIM-rec-1', Dinheiro.deCentavos(4000n))).toBe(true);
    expect(await adaptador.consultarCobranca('SIM-rec-1')).toMatchObject({
      situacao: 'PAGA',
      valorPago: Dinheiro.deCentavos(4000n),
    });
    relogio.avancarSegundos(1801);
    await adaptador.criarCobranca({ ...COBRANCA, recargaId: 'rec-2' });
    relogio.avancarSegundos(1801);
    expect((await adaptador.consultarCobranca('SIM-rec-2')).situacao).toBe('EXPIRADA');
  });

  it('paga sem valor gravado usa o valor da cobrança; sem registro está expirada', async () => {
    armazenamento.dados.set('SIM-rec-3', {
      situacao: 'PAGA',
      valorCentavos: 5000,
      valorPagoCentavos: null,
      expiraEmMs: 0,
    });
    expect((await adaptador.consultarCobranca('SIM-rec-3')).valorPago).toEqual(
      Dinheiro.deCentavos(5000n),
    );
    expect(await adaptador.consultarCobranca('OUTRA')).toEqual({
      situacao: 'EXPIRADA',
      valorPago: null,
      recargaId: null,
      detalhe: 'simulado/expirado',
    });
    expect(await adaptador.pagar('OUTRA', Dinheiro.deCentavos(1n))).toBe(false);
  });
});
