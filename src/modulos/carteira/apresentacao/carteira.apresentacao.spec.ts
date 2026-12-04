import { Writable } from 'node:stream';
import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  LivroCaixaMemoria,
  opcoesCarteira,
  TermosAceiteMemoria,
} from '../../../../test/falsos/carteira';
import { HubTempoRealFalso } from '../../../../test/falsos/organizacoes';
import {
  AuditoriaMemoria,
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from '../../../../test/falsos/provedores.falsos';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { AceitarTermosCasoDeUso } from '../aplicacao/casos-de-uso/aceitar-termos.caso-de-uso';
import { ConsultarAceiteTermosCasoDeUso } from '../aplicacao/casos-de-uso/consultar-aceite-termos.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from '../aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { CreditarCasoDeUso } from '../aplicacao/casos-de-uso/creditar.caso-de-uso';
import { ExportarExtratoCsvCasoDeUso } from '../aplicacao/casos-de-uso/exportar-extrato-csv.caso-de-uso';
import { ListarLancamentosCasoDeUso } from '../aplicacao/casos-de-uso/listar-lancamentos.caso-de-uso';
import { MovimentacaoCarteira } from '../aplicacao/casos-de-uso/movimentacao-carteira';
import { ObterCarteiraCasoDeUso } from '../aplicacao/casos-de-uso/obter-carteira.caso-de-uso';
import {
  lancamentoDaLinha,
  linhaDoLancamento,
} from '../infraestrutura/persistencia/lancamento.mapeador';
import { CarteiraControlador, type RespostaCsv } from './carteira.controlador';
import {
  filtroExtratoEsquema,
  lancamentoEsquema,
  listarLancamentosEsquema,
} from './carteira.esquemas';
import { filtroExtrato, organizacaoAtiva } from './mapeadores';

const ORG = 'org-1';
const USUARIO: UsuarioAutenticado = {
  usuarioId: 'u1',
  sessaoId: 's1',
  organizacaoId: ORG,
  perfilPlataforma: null,
  segundoFatorVerificado: true,
  emailConfirmado: true,
  cadastroCompleto: true,
  doisFatoresAtivo: false,
  ip: '203.0.113.7',
  requestId: 'req-1',
};

/** Resposta falsa do Express: guarda status, cabeçalhos e o corpo escrito em fluxo. */
class RespostaFalsa extends Writable implements RespostaCsv {
  codigo = 0;
  readonly cabecalhos = new Map<string, string>();
  corpo = '';

  override _write(pedaco: Buffer, _codificacao: string, pronto: () => void): void {
    this.corpo += pedaco.toString('utf8');
    pronto();
  }

  status(codigo: number): this {
    this.codigo = codigo;
    return this;
  }

  setHeader(nome: string, valor: string): this {
    this.cabecalhos.set(nome, valor);
    return this;
  }
}

function montar() {
  const livro = new LivroCaixaMemoria();
  const termos = new TermosAceiteMemoria();
  const relogio = new RelogioFalso();
  const geradorId = new GeradorIdSequencial();
  const transacao = new TransacaoFalsa();
  const auditoria = new AuditoriaMemoria();
  const opcoes = opcoesCarteira();
  const movimentacao = new MovimentacaoCarteira(
    livro,
    livro,
    transacao,
    new HubTempoRealFalso(),
    geradorId,
    relogio,
  );
  const consultarTermos = new ConsultarAceiteTermosCasoDeUso(termos, opcoes);
  const controlador = new CarteiraControlador(
    new ObterCarteiraCasoDeUso(new ConsultarSaldoCasoDeUso(livro), consultarTermos),
    new AceitarTermosCasoDeUso(termos, opcoes, transacao, auditoria, geradorId, relogio),
    new ListarLancamentosCasoDeUso(livro),
    new ExportarExtratoCsvCasoDeUso(livro, opcoes, relogio),
  );
  return { livro, termos, auditoria, controlador, creditar: new CreditarCasoDeUso(movimentacao) };
}

describe('apresentação da carteira', () => {
  let kit: ReturnType<typeof montar>;

  beforeEach(async () => {
    kit = montar();
    await kit.creditar.executar({
      organizacaoId: ORG,
      referencia: { tipo: 'RECARGA', id: '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61' },
      autor: { tipo: 'SISTEMA', id: null },
      valor: Dinheiro.deCentavos(5000n),
      descricao: 'Recarga Pix',
    });
  });

  it('resumo com saldos em centavos, Termos e limites da recarga', async () => {
    expect(await kit.controlador.obter(USUARIO)).toEqual({
      saldoDisponivelCentavos: 5000,
      saldoReservadoCentavos: 0,
      termos: {
        versaoAtual: '2026-12-03',
        url: 'https://wabazsms.localhost/termos',
        aceitos: false,
      },
      recarga: expect.objectContaining({ minimaCentavos: expect.any(Number) }),
    });
  });

  it('aceita os Termos com IP e rastreio da sessão', async () => {
    await kit.controlador.aceitar({ versao: '2026-12-03' }, USUARIO);
    expect(kit.termos.aceites[0]).toMatchObject({
      usuarioId: 'u1',
      organizacaoId: ORG,
      ip: '203.0.113.7',
    });
    expect(kit.auditoria.entradas[0]).toMatchObject({
      acao: 'carteira.termos_aceitos',
      rastreio: 'req-1',
    });
    expect((await kit.controlador.obter(USUARIO)).termos.aceitos).toBe(true);
  });

  it('lista o extrato paginado no contrato público', async () => {
    const consulta = listarLancamentosEsquema.parse({ tipo: 'CREDITO', de: '2026-12-01' });
    const pagina = await kit.controlador.listar(consulta, USUARIO);
    expect(pagina).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });
    expect(pagina.itens[0]).toMatchObject({
      tipo: 'CREDITO',
      valorCentavos: 5000,
      efeitoDisponivelCentavos: 5000,
      saldoDisponivelAposCentavos: 5000,
      referencia: { tipo: 'RECARGA' },
      descricao: 'Recarga Pix',
    });
    expect(lancamentoEsquema.safeParse(pagina.itens[0]).success).toBe(true);
  });

  it('exporta o CSV em fluxo com cabeçalhos de download', async () => {
    const res = new RespostaFalsa();
    await kit.controlador.exportar(filtroExtratoEsquema.parse({}), USUARIO, res);
    expect(res.codigo).toBe(200);
    expect(res.cabecalhos.get('Content-Type')).toBe('text/csv; charset=utf-8');
    expect(res.cabecalhos.get('Content-Disposition')).toBe(
      'attachment; filename="extrato-2026-12-03.csv"',
    );
    expect(res.cabecalhos.get('Cache-Control')).toBe('no-store');
    expect(res.corpo.startsWith('﻿')).toBe(true);
    expect(res.corpo).toContain('Recarga Pix');
  });

  it('filtro do extrato só leva o que veio; sem organização ativa é proibido', () => {
    expect(filtroExtrato(ORG, {})).toEqual({ organizacaoId: ORG });
    expect(filtroExtrato(ORG, { tipo: ['RESERVA'], de: '2026-12-01', ate: '2026-12-03' })).toEqual({
      organizacaoId: ORG,
      tipos: ['RESERVA'],
      de: '2026-12-01',
      ate: '2026-12-03',
    });
    expect(() => organizacaoAtiva({ ...USUARIO, organizacaoId: null })).toThrow(ErroDominio);
  });

  it('mapeador do livro-caixa: ida e volta fiéis; tipo de referência estranho falha alto', () => {
    const lancamento = kit.livro.lancamentos[0];
    if (lancamento === undefined) throw new Error('sem lançamento');
    const linha = linhaDoLancamento(lancamento);
    expect(linha.valorCentavos).toBe(5000n);
    expect(lancamentoDaLinha(linha).paraProps()).toEqual(lancamento.paraProps());
    expect(() => lancamentoDaLinha({ ...linha, referenciaTipo: 'OUTRO' })).toThrow(
      'Tipo de referência desconhecido',
    );
  });
});
