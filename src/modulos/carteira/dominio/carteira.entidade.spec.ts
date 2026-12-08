import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import {
  Carteira,
  carteiraVazia,
  type ContextoMovimento,
  validarMotivo,
} from './carteira.entidade';
import { ErroInvarianteCarteira } from './carteira.erros';
import { type Lancamento } from './lancamento.entidade';
import type { ReferenciaLancamento } from './referencia-lancamento';

const R = (centavos: number): Dinheiro => Dinheiro.deCentavos(BigInt(centavos));
const PEDIDO: ReferenciaLancamento = { tipo: 'PEDIDO', id: '00000000-0000-7000-8000-0000000000aa' };
const AGORA = new Date('2026-12-03T12:00:00.000Z');

function contexto(): ContextoMovimento {
  let n = 0;
  return {
    autor: { tipo: 'SISTEMA', id: null },
    agora: AGORA,
    gerarId: () => {
      n += 1;
      return `lancamento-${String(n)}`;
    },
  };
}

function carteira(disponivel: number, reservado = 0, sequencia = 0n): Carteira {
  return Carteira.reconstituir({
    id: 'carteira-1',
    organizacaoId: 'org-1',
    saldoDisponivel: R(disponivel),
    saldoReservado: R(reservado),
    sequencia,
  });
}

function codigoDe(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('esperava erro');
}

describe('Carteira (livro-caixa, spec 004)', () => {
  it('RF01: sequencia mista deixa os saldos acumulados e a soma dos efeitos bate', () => {
    const c = carteiraVazia('carteira-1', 'org-1');
    const ctx = contexto();
    const todos: Lancamento[] = [];
    const credito = c.creditar(
      { valor: R(10_000), referencia: { tipo: 'RECARGA', id: 'r1' }, descricao: 'Recarga Pix' },
      [],
      ctx,
    );
    todos.push(...credito.novos);
    const reserva1 = c.reservar(
      { valor: R(1300), referencia: PEDIDO, descricao: 'Reserva' },
      [],
      ctx,
    );
    todos.push(...reserva1.novos);
    todos.push(
      ...c.capturar({ referencia: PEDIDO, descricao: 'Captura' }, reserva1.novos, ctx).novos,
    );
    const outro: ReferenciaLancamento = { tipo: 'PEDIDO', id: 'p2' };
    const reserva2 = c.reservar(
      { valor: R(900), referencia: outro, descricao: 'Reserva' },
      [],
      ctx,
    );
    todos.push(...reserva2.novos);
    todos.push(
      ...c.liberar({ referencia: outro, descricao: 'Liberado' }, reserva2.novos, ctx).novos,
    );
    todos.push(
      ...c.ajustar(
        { valor: R(-500), referencia: { tipo: 'AJUSTE', id: 'a1' }, motivo: 'Correcao' },
        [],
        ctx,
      ).novos,
    );

    expect(c.saldoDisponivel.centavos).toBe(8200n);
    expect(c.saldoReservado.centavos).toBe(0n);
    expect(c.sequencia).toBe(6n);
    const soma = todos.reduce((total, l) => total + l.paraProps().efeitoDisponivel.centavos, 0n);
    expect(soma).toBe(8200n);
    const ultimo = todos.at(-1)?.paraProps();
    expect(ultimo?.saldoDisponivelApos.centavos).toBe(8200n);
    expect(ultimo).toMatchObject({
      tipo: 'AJUSTE',
      sequencia: 6n,
      motivo: 'Correcao',
      descricao: 'Ajuste manual: Correcao',
      criadoEm: AGORA,
      carteiraId: 'carteira-1',
      organizacaoId: 'org-1',
    });
    expect(todos.map((l) => l.id)).toEqual([
      'lancamento-1',
      'lancamento-2',
      'lancamento-3',
      'lancamento-4',
      'lancamento-5',
      'lancamento-6',
    ]);
  });

  it('RF05: reserva com saldo insuficiente diz quanto falta', () => {
    try {
      carteira(950).reservar(
        { valor: R(1300), referencia: PEDIDO, descricao: 'x' },
        [],
        contexto(),
      );
      throw new Error('esperava erro');
    } catch (erro) {
      expect(erro).toBeInstanceOf(ErroDominio);
      const e = erro as ErroDominio;
      expect(e.codigo).toBe('CARTEIRA_SALDO_INSUFICIENTE');
      expect(e.extensoes).toEqual({ faltaCentavos: 350 });
      expect(e.mensagemUsuario).toContain('R$ 3,50');
    }
  });

  it('ADR-003: repetir a reserva devolve a mesma; outro valor e referencia em uso', () => {
    const c = carteira(5000);
    const ctx = contexto();
    const { novos } = c.reservar({ valor: R(1300), referencia: PEDIDO, descricao: 'x' }, [], ctx);
    const repetida = c.reservar({ valor: R(1300), referencia: PEDIDO, descricao: 'x' }, novos, ctx);
    expect(repetida.novos).toEqual([]);
    expect(repetida.lancamentos).toEqual(novos);
    expect(
      codigoDe(() =>
        c.reservar({ valor: R(1000), referencia: PEDIDO, descricao: 'x' }, novos, ctx),
      ),
    ).toBe('CARTEIRA_REFERENCIA_EM_USO');
  });

  it('RF08: captura e liberacao respeitam a situacao da reserva', () => {
    const c = carteira(5000);
    const ctx = contexto();
    expect(codigoDe(() => c.capturar({ referencia: PEDIDO, descricao: 'x' }, [], ctx))).toBe(
      'CARTEIRA_RESERVA_INEXISTENTE',
    );
    expect(codigoDe(() => c.liberar({ referencia: PEDIDO, descricao: 'x' }, [], ctx))).toBe(
      'CARTEIRA_RESERVA_INEXISTENTE',
    );
    const reserva = c.reservar(
      { valor: R(1300), referencia: PEDIDO, descricao: 'x' },
      [],
      ctx,
    ).novos;
    const captura = c.capturar({ referencia: PEDIDO, descricao: 'x' }, reserva, ctx).novos;
    expect(captura[0]?.paraProps()).toMatchObject({ tipo: 'CAPTURA', valor: R(1300) });
    const ambos = [...reserva, ...captura];
    expect(c.capturar({ referencia: PEDIDO, descricao: 'x' }, ambos, ctx)).toEqual({
      lancamentos: captura,
      novos: [],
    });
    expect(codigoDe(() => c.liberar({ referencia: PEDIDO, descricao: 'x' }, ambos, ctx))).toBe(
      'CARTEIRA_RESERVA_JA_CAPTURADA',
    );

    const outro: ReferenciaLancamento = { tipo: 'PEDIDO', id: 'p2' };
    const reserva2 = c.reservar(
      { valor: R(900), referencia: outro, descricao: 'x' },
      [],
      ctx,
    ).novos;
    const liberacao = c.liberar({ referencia: outro, descricao: 'x' }, reserva2, ctx).novos;
    const ambos2 = [...reserva2, ...liberacao];
    expect(c.liberar({ referencia: outro, descricao: 'x' }, ambos2, ctx).lancamentos).toEqual(
      liberacao,
    );
    expect(codigoDe(() => c.capturar({ referencia: outro, descricao: 'x' }, ambos2, ctx))).toBe(
      'CARTEIRA_RESERVA_JA_LIBERADA',
    );
    expect(c.saldoDisponivel.centavos).toBe(3700n);
  });

  it('RF09: cobranca direta cria reserva e captura e repete sem efeito', () => {
    const c = carteira(2000);
    const ctx = contexto();
    const ref: ReferenciaLancamento = { tipo: 'LANDING_PUBLICACAO', id: 'l1' };
    const cobranca = c.cobrarDireto(
      { valor: R(1500), referencia: ref, descricao: 'Landing' },
      [],
      ctx,
    );
    expect(cobranca.novos.map((l) => l.tipo)).toEqual(['RESERVA', 'CAPTURA']);
    expect(c.saldoDisponivel.centavos).toBe(500n);
    expect(c.saldoReservado.centavos).toBe(0n);
    const repetida = c.cobrarDireto(
      { valor: R(1500), referencia: ref, descricao: 'Landing' },
      cobranca.novos,
      ctx,
    );
    expect(repetida).toEqual({ lancamentos: cobranca.novos, novos: [] });
    expect(
      codigoDe(() =>
        c.cobrarDireto({ valor: R(100), referencia: ref, descricao: 'x' }, cobranca.novos, ctx),
      ),
    ).toBe('CARTEIRA_REFERENCIA_EM_USO');
    const aberta = c.reservar({ valor: R(100), referencia: PEDIDO, descricao: 'x' }, [], ctx).novos;
    expect(
      codigoDe(() =>
        c.cobrarDireto({ valor: R(100), referencia: PEDIDO, descricao: 'x' }, aberta, ctx),
      ),
    ).toBe('CARTEIRA_REFERENCIA_EM_USO');
    expect(
      codigoDe(() =>
        c.cobrarDireto(
          { valor: R(5000), referencia: { tipo: 'PEDIDO', id: 'p9' }, descricao: 'x' },
          [],
          ctx,
        ),
      ),
    ).toBe('CARTEIRA_SALDO_INSUFICIENTE');
  });

  it('creditar repetido devolve o mesmo credito', () => {
    const c = carteira(0);
    const ctx = contexto();
    const ref: ReferenciaLancamento = { tipo: 'RECARGA', id: 'r1' };
    const { novos } = c.creditar(
      { valor: R(5000), referencia: ref, descricao: 'Recarga Pix' },
      [],
      ctx,
    );
    expect(
      c.creditar({ valor: R(5000), referencia: ref, descricao: 'Recarga Pix' }, novos, ctx),
    ).toEqual({
      lancamentos: novos,
      novos: [],
    });
    expect(c.saldoDisponivel.centavos).toBe(5000n);
  });

  it('RF10: estorno ate o capturado, um so por referencia', () => {
    const c = carteira(5000);
    const ctx = contexto();
    expect(
      codigoDe(() => c.estornar({ referencia: PEDIDO, motivo: 'Motivo valido' }, [], ctx)),
    ).toBe('CARTEIRA_RESERVA_INEXISTENTE');
    const reserva = c.reservar(
      { valor: R(1300), referencia: PEDIDO, descricao: 'x' },
      [],
      ctx,
    ).novos;
    expect(
      codigoDe(() => c.estornar({ referencia: PEDIDO, motivo: 'Motivo valido' }, reserva, ctx)),
    ).toBe('CARTEIRA_RESERVA_INEXISTENTE');
    const captura = c.capturar({ referencia: PEDIDO, descricao: 'x' }, reserva, ctx).novos;
    const lancados = [...reserva, ...captura];
    expect(
      codigoDe(() =>
        c.estornar({ referencia: PEDIDO, valor: R(1400), motivo: 'Motivo' }, lancados, ctx),
      ),
    ).toBe('CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO');
    expect(
      codigoDe(() =>
        c.estornar({ referencia: PEDIDO, valor: R(0), motivo: 'Motivo' }, lancados, ctx),
      ),
    ).toBe('CARTEIRA_VALOR_INVALIDO');
    expect(codigoDe(() => c.estornar({ referencia: PEDIDO, motivo: 'abc' }, lancados, ctx))).toBe(
      'CARTEIRA_MOTIVO_INVALIDO',
    );
    const estorno = c.estornar(
      { referencia: PEDIDO, motivo: '  Codigo invalido  ' },
      lancados,
      ctx,
    );
    expect(estorno.novos[0]?.paraProps()).toMatchObject({
      tipo: 'ESTORNO',
      valor: R(1300),
      motivo: 'Codigo invalido',
      descricao: 'Estorno: Codigo invalido',
    });
    expect(c.saldoDisponivel.centavos).toBe(5000n);
    expect(
      codigoDe(() =>
        c.estornar(
          { referencia: PEDIDO, valor: R(100), motivo: 'Outro motivo' },
          [...lancados, ...estorno.novos],
          ctx,
        ),
      ),
    ).toBe('CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO');
    expect(
      codigoDe(() =>
        carteira(0).reservar({ valor: R(0), referencia: PEDIDO, descricao: 'x' }, [], ctx),
      ),
    ).toBe('CARTEIRA_VALOR_INVALIDO');
  });

  it('RF11: ajuste com sinal, motivo e sem saldo negativo', () => {
    const c = carteira(15_000);
    const ctx = contexto();
    const ref: ReferenciaLancamento = { tipo: 'AJUSTE', id: 'a1' };
    expect(
      codigoDe(() => c.ajustar({ valor: R(-20_000), referencia: ref, motivo: 'Teste' }, [], ctx)),
    ).toBe('CARTEIRA_AJUSTE_SALDO_NEGATIVO');
    expect(
      codigoDe(() => c.ajustar({ valor: R(0), referencia: ref, motivo: 'Teste' }, [], ctx)),
    ).toBe('CARTEIRA_VALOR_INVALIDO');
    expect(
      codigoDe(() => c.ajustar({ valor: R(5000), referencia: ref, motivo: 'Test' }, [], ctx)),
    ).toBe('CARTEIRA_MOTIVO_INVALIDO');
    const ajuste = c.ajustar({ valor: R(5000), referencia: ref, motivo: 'Teste' }, [], ctx);
    expect(ajuste.novos[0]?.paraProps()).toMatchObject({
      tipo: 'AJUSTE',
      valor: R(5000),
      efeitoDisponivel: R(5000),
      efeitoReservado: R(0),
    });
    expect(
      c.ajustar({ valor: R(5000), referencia: ref, motivo: 'Teste' }, ajuste.novos, ctx).novos,
    ).toEqual([]);
    const negativo = c.ajustar(
      { valor: R(-20_000), referencia: { tipo: 'AJUSTE', id: 'a2' }, motivo: 'Retirada' },
      [],
      ctx,
    );
    expect(negativo.novos[0]?.paraProps()).toMatchObject({
      valor: R(20_000),
      efeitoDisponivel: R(-20_000),
    });
    expect(c.saldoDisponivel.centavos).toBe(0n);
  });

  it('recusa referencia gravada por outra carteira e valor nao positivo', () => {
    const c = carteira(5000);
    const ctx = contexto();
    const alheio = carteira(5000);
    const deOutra = Carteira.reconstituir({
      id: 'carteira-2',
      organizacaoId: 'org-2',
      saldoDisponivel: R(5000),
      saldoReservado: R(0),
      sequencia: 0n,
    }).reservar({ valor: R(100), referencia: PEDIDO, descricao: 'x' }, [], ctx).novos;
    expect(codigoDe(() => c.capturar({ referencia: PEDIDO, descricao: 'x' }, deOutra, ctx))).toBe(
      'CARTEIRA_REFERENCIA_EM_USO',
    );
    expect(
      codigoDe(() =>
        alheio.creditar({ valor: R(-1), referencia: PEDIDO, descricao: 'x' }, [], ctx),
      ),
    ).toBe('CARTEIRA_VALOR_INVALIDO');
  });

  it('erro de invariante quando o reservado ficaria negativo (dado inconsistente)', () => {
    const c = carteira(5000, 0);
    const reservaDeOutroSaldo = carteira(5000).reservar(
      { valor: R(1300), referencia: PEDIDO, descricao: 'x' },
      [],
      contexto(),
    ).novos;
    expect(() =>
      c.capturar({ referencia: PEDIDO, descricao: 'x' }, reservaDeOutroSaldo, contexto()),
    ).toThrow(ErroInvarianteCarteira);
  });

  it('validarMotivo aceita 5 a 500 caracteres depois de aparar', () => {
    expect(validarMotivo('  12345 ')).toBe('12345');
    expect(validarMotivo('x'.repeat(500))).toHaveLength(500);
    expect(codigoDe(() => validarMotivo('x'.repeat(501)))).toBe('CARTEIRA_MOTIVO_INVALIDO');
  });
});
