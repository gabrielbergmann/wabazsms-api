import { beforeEach, describe, expect, it } from '@jest/globals';
import { capacidades, RelogioFalso } from '../../../../../test/falsos/provedores.falsos';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroProvedor } from '../../dominio/erro-provedor';
import {
  type AtivacaoSimulada,
  type ArmazenamentoSimulado,
  type ComportamentoSimulado,
  SimuladoAdaptador,
} from './simulado.adaptador';

class ArmazenamentoMemoria implements ArmazenamentoSimulado {
  readonly ativacoes = new Map<string, AtivacaoSimulada>();

  gravar(referencia: string, ativacao: AtivacaoSimulada): Promise<void> {
    this.ativacoes.set(referencia, structuredClone(ativacao));
    return Promise.resolve();
  }

  ler(referencia: string): Promise<AtivacaoSimulada | null> {
    const ativacao = this.ativacoes.get(referencia);
    return Promise.resolve(ativacao === undefined ? null : structuredClone(ativacao));
  }
}

describe('SimuladoAdaptador', () => {
  let relogio: RelogioFalso;
  let armazenamento: ArmazenamentoMemoria;
  const caps = capacidades({ cancelamentoMinimoSegundos: 30, janelaMaximaSegundos: 1200 });
  const adaptador = (comportamento: ComportamentoSimulado = 'ENTREGA'): SimuladoAdaptador =>
    new SimuladoAdaptador(caps, armazenamento, relogio, {
      atrasoCodigoSegundos: 15,
      comportamento,
      custoCentavos: 250n,
      compraTimeoutMs: 20,
    });

  beforeEach(() => {
    relogio = new RelogioFalso();
    armazenamento = new ArmazenamentoMemoria();
  });

  it('oferta e saldo fixos', async () => {
    expect(await adaptador().consultarOferta()).toEqual({
      disponivel: true,
      quantidade: 999,
      custo: Dinheiro.deCentavos(250n),
      custoPremium: Dinheiro.deCentavos(250n),
      taxaDeclarada: null,
    });
    expect(await adaptador().consultarSaldo()).toEqual(Dinheiro.deCentavos(1_000_000n));
    expect(adaptador().capacidades()).toBe(caps);
  });

  it('entrega número na hora e código depois do atraso; novo SMS gera outro código', async () => {
    const simulado = adaptador();
    const comprado = await simulado.comprarNumero();
    expect(comprado.numeroTelefone).toMatch(/^\+55119\d{8}$/);
    expect(comprado.custo).toEqual(Dinheiro.deCentavos(250n));
    const ref = comprado.referenciaExterna;
    expect(await simulado.consultarEstado(ref)).toEqual({ tipo: 'AGUARDANDO_CODIGO' });
    await expect(simulado.pedirNovoSms(ref)).rejects.toBeInstanceOf(ErroProvedor);

    relogio.avancarSegundos(15);
    const estado = await simulado.consultarEstado(ref);
    expect(estado).toMatchObject({ tipo: 'CODIGO_RECEBIDO' });
    const primeiro = estado.tipo === 'CODIGO_RECEBIDO' ? estado.codigo : '';
    expect(primeiro).toMatch(/^\d{6}$/);
    expect(await simulado.cancelar(ref)).toBe('CODIGO_JA_RECEBIDO');

    await simulado.pedirNovoSms(ref);
    expect(armazenamento.ativacoes.get(ref)?.codigos).toHaveLength(2);
    relogio.avancarSegundos(15);
    await simulado.concluir(ref);
    expect(armazenamento.ativacoes.get(ref)?.status).toBe('CONCLUIDA');
    await expect(simulado.concluir(ref)).rejects.toMatchObject({
      categoria: 'RESPOSTA_DESCONHECIDA',
    });
  });

  it('cancelamento respeita o tempo mínimo; inexistente conta como cancelada', async () => {
    const simulado = adaptador('SEM_CODIGO');
    const { referenciaExterna: ref } = await simulado.comprarNumero();
    expect(await simulado.cancelar(ref)).toBe('AINDA_NAO_PERMITIDO');
    relogio.avancarSegundos(30);
    expect(await simulado.cancelar(ref)).toBe('CANCELADA');
    expect(await simulado.cancelar(ref)).toBe('CANCELADA');
    expect(await simulado.consultarEstado(ref)).toEqual({ tipo: 'ENCERRADA_PELO_PROVEDOR' });
    expect(await simulado.cancelar('nao-existe')).toBe('CANCELADA');
    expect(await simulado.consultarEstado('nao-existe')).toEqual({
      tipo: 'ENCERRADA_PELO_PROVEDOR',
    });
  });

  it('sem código, a ativação vence na janela do fornecedor', async () => {
    const simulado = adaptador('SEM_CODIGO');
    const { referenciaExterna: ref } = await simulado.comprarNumero();
    relogio.avancarSegundos(1199);
    expect(await simulado.consultarEstado(ref)).toEqual({ tipo: 'AGUARDANDO_CODIGO' });
    relogio.avancarSegundos(1);
    expect(await simulado.consultarEstado(ref)).toEqual({ tipo: 'ENCERRADA_PELO_PROVEDOR' });
  });

  it('SEM_NUMERO recusa e LENTO estoura o tempo limite', async () => {
    await expect(adaptador('SEM_NUMERO').comprarNumero()).rejects.toMatchObject({
      categoria: 'SEM_NUMERO',
    });
    await expect(adaptador('LENTO').comprarNumero()).rejects.toMatchObject({
      categoria: 'INDISPONIVEL',
      tempoEsgotado: true,
    });
  });
});
