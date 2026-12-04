import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { efeitosDoTipo, Lancamento, TIPOS_LANCAMENTO } from './lancamento.entidade';
import { ehMesmaReferencia } from './referencia-lancamento';
import { situacaoDaReserva } from './situacao-reserva';

const v = Dinheiro.deCentavos(1300n);

describe('efeitosDoTipo (tabela de efeitos da spec 004)', () => {
  it.each([
    ['CREDITO', 1300n, 0n],
    ['RESERVA', -1300n, 1300n],
    ['CAPTURA', 0n, -1300n],
    ['LIBERACAO', 1300n, -1300n],
    ['ESTORNO', 1300n, 0n],
    ['AJUSTE', 1300n, 0n],
  ] as const)('%s', (tipo, disponivel, reservado) => {
    const efeitos = efeitosDoTipo(tipo, v);
    expect(efeitos.disponivel.centavos).toBe(disponivel);
    expect(efeitos.reservado.centavos).toBe(reservado);
  });

  it('AJUSTE negativo tira do disponivel', () => {
    expect(efeitosDoTipo('AJUSTE', v, true).disponivel.centavos).toBe(-1300n);
    expect(TIPOS_LANCAMENTO).toHaveLength(6);
  });
});

describe('Lancamento e situacao da reserva', () => {
  const base = {
    carteiraId: 'c1',
    organizacaoId: 'o1',
    sequencia: 1n,
    valor: v,
    efeitoDisponivel: v,
    efeitoReservado: v,
    saldoDisponivelApos: v,
    saldoReservadoApos: v,
    referencia: { tipo: 'PEDIDO' as const, id: 'p1' },
    descricao: 'x',
    motivo: null,
    autor: { tipo: 'USUARIO' as const, id: 'u1' },
    criadoEm: new Date(0),
  };

  it('reconstitui sem compartilhar o objeto de entrada', () => {
    const props = { ...base, id: 'l1', tipo: 'RESERVA' as const };
    const lancamento = Lancamento.reconstituir(props);
    props.descricao = 'mudou';
    expect(lancamento.paraProps().descricao).toBe('x');
    expect([lancamento.id, lancamento.tipo, lancamento.carteiraId]).toEqual([
      'l1',
      'RESERVA',
      'c1',
    ]);
  });

  it('deriva inexistente, aberta, capturada e liberada', () => {
    const reserva = Lancamento.reconstituir({ ...base, id: 'r', tipo: 'RESERVA' });
    const captura = Lancamento.reconstituir({ ...base, id: 'c', tipo: 'CAPTURA' });
    const liberacao = Lancamento.reconstituir({ ...base, id: 'l', tipo: 'LIBERACAO' });
    expect(situacaoDaReserva([]).estado).toBe('INEXISTENTE');
    expect(situacaoDaReserva([reserva]).estado).toBe('ABERTA');
    expect(situacaoDaReserva([reserva, captura]).estado).toBe('CAPTURADA');
    expect(situacaoDaReserva([reserva, liberacao]).estado).toBe('LIBERADA');
  });

  it('compara referencias por tipo e id', () => {
    expect(ehMesmaReferencia({ tipo: 'PEDIDO', id: 'a' }, { tipo: 'PEDIDO', id: 'a' })).toBe(true);
    expect(ehMesmaReferencia({ tipo: 'PEDIDO', id: 'a' }, { tipo: 'AJUSTE', id: 'a' })).toBe(false);
  });
});
