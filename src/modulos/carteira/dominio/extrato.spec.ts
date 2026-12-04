import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { CarteiraErros } from './carteira.erros';
import {
  dataSaoPaulo,
  formatarDataHoraSaoPaulo,
  inicioDoDiaEmSaoPaulo,
} from '../../../compartilhado/dominio/fuso-sao-paulo';
import { Lancamento, type TipoLancamento } from './lancamento.entidade';
import {
  BOM_UTF8,
  CABECALHO_CSV_EXTRATO,
  celulaTextoCsv,
  formatarCentavosCsv,
  linhaExtratoCsv,
} from './linha-extrato-csv';
import { periodoDoExtrato } from './periodo-extrato';
import { exigirVersaoAtual } from './termos';

function codigoDe(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('esperava erro');
}

const R = (c: bigint): Dinheiro => Dinheiro.deCentavos(c);

function lancamento(tipo: TipoLancamento, descricao: string, disp: bigint, res: bigint) {
  return Lancamento.reconstituir({
    id: 'l1',
    carteiraId: 'c1',
    organizacaoId: 'o1',
    sequencia: 2n,
    tipo,
    valor: R(1300n),
    efeitoDisponivel: R(disp),
    efeitoReservado: R(res),
    saldoDisponivelApos: R(123_456n),
    saldoReservadoApos: R(1300n),
    referencia: { tipo: 'PEDIDO', id: 'p1' },
    descricao,
    motivo: null,
    autor: { tipo: 'SISTEMA', id: null },
    criadoEm: new Date('2026-12-02T02:30:00.000Z'),
  });
}

describe('periodo do extrato em America/Sao_Paulo (RF14)', () => {
  it('converte um dia de Sao Paulo no intervalo UTC', () => {
    const periodo = periodoDoExtrato('2026-12-01', '2026-12-01');
    expect(periodo.inicio?.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    expect(periodo.fim?.toISOString()).toBe('2026-12-02T03:00:00.000Z');
  });

  it('aceita lado aberto e ate 366 dias', () => {
    expect(periodoDoExtrato()).toEqual({ inicio: null, fim: null });
    expect(periodoDoExtrato('2026-01-01').fim).toBeNull();
    expect(periodoDoExtrato(undefined, '2026-01-01').inicio).toBeNull();
    expect(periodoDoExtrato('2026-01-01', '2027-01-01').fim?.toISOString()).toBe(
      '2027-01-02T03:00:00.000Z',
    );
  });

  it('recusa 367 dias, inicio depois do fim e data inexistente', () => {
    expect(codigoDe(() => periodoDoExtrato('2026-01-01', '2027-01-02'))).toBe(
      'CARTEIRA_PERIODO_INVALIDO',
    );
    expect(codigoDe(() => periodoDoExtrato('2026-12-02', '2026-12-01'))).toBe(
      'CARTEIRA_PERIODO_INVALIDO',
    );
    expect(codigoDe(() => periodoDoExtrato('2026-02-31'))).toBe('CARTEIRA_PERIODO_INVALIDO');
    expect(inicioDoDiaEmSaoPaulo('02/12/2026')).toBeNull();
    expect(inicioDoDiaEmSaoPaulo('2026-13-01')).toBeNull();
  });

  it('formata data e hora de Sao Paulo', () => {
    expect(dataSaoPaulo(new Date('2026-12-02T02:30:00.000Z'))).toBe('2026-12-01');
    expect(dataSaoPaulo(new Date('2026-12-02T03:00:00.000Z'))).toBe('2026-12-02');
    expect(formatarDataHoraSaoPaulo(new Date('2026-12-02T02:30:00.000Z'))).toBe(
      '01/12/2026 23:30:00',
    );
  });
});

describe('CSV do extrato (RF15, RF16)', () => {
  it('formata centavos com virgula e sem separador de milhar', () => {
    expect(formatarCentavosCsv(-1300n)).toBe('-13,00');
    expect(formatarCentavosCsv(123_456n)).toBe('1234,56');
    expect(formatarCentavosCsv(5n)).toBe('0,05');
  });

  it('neutraliza formulas e aplica aspas da RFC 4180', () => {
    expect(celulaTextoCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celulaTextoCsv('+1')).toBe(`"'+1"`);
    expect(celulaTextoCsv('@x')).toBe(`"'@x"`);
    expect(celulaTextoCsv('\tx')).toBe(`"'\tx"`);
    expect(celulaTextoCsv('-5')).toBe(`"'-5"`);
    expect(celulaTextoCsv('a;b')).toBe('"a;b"');
    expect(celulaTextoCsv('Reserva do pedido Silver')).toBe('Reserva do pedido Silver');
  });

  it('linha mostra o efeito no disponivel e, na captura, o do reservado', () => {
    expect(linhaExtratoCsv(lancamento('RESERVA', 'Reserva do pedido Silver', -1300n, 1300n))).toBe(
      '01/12/2026 23:30:00;RESERVA;Reserva do pedido Silver;-13,00;1234,56;13,00;PEDIDO;p1',
    );
    expect(linhaExtratoCsv(lancamento('CAPTURA', 'Pedido concluído', 0n, -1300n))).toContain(
      ';CAPTURA;Pedido concluído;-13,00;',
    );
    expect(CABECALHO_CSV_EXTRATO.join(';')).toBe(
      'data;tipo;descricao;valor;saldo_disponivel;saldo_reservado;referencia_tipo;referencia_id',
    );
    expect(BOM_UTF8).toBe('﻿');
  });
});

describe('termos e erros', () => {
  it('so aceita a versao atual', () => {
    expect(() => {
      exigirVersaoAtual('2026-12-03', '2026-12-03');
    }).not.toThrow();
    expect(
      codigoDe(() => {
        exigirVersaoAtual('2026-01-01', '2026-12-03');
      }),
    ).toBe('CARTEIRA_TERMOS_VERSAO_DESATUALIZADA');
  });

  it('catalogo tem codigos e tipos estaveis', () => {
    expect(CarteiraErros.termosNaoAceitos()).toMatchObject({
      codigo: 'CARTEIRA_TERMOS_NAO_ACEITOS',
      tipo: 'REGRA_NEGOCIO',
    });
    expect(CarteiraErros.exportacaoGrandeDemais(50_000).mensagemUsuario).toContain('50.000');
    expect(CarteiraErros.exportacaoGrandeDemais(10).codigo).toBe(
      'CARTEIRA_EXPORTACAO_GRANDE_DEMAIS',
    );
    expect(CarteiraErros.semOrganizacaoAtiva()).toMatchObject({
      codigo: 'ACESSO_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
    });
  });
});
