import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  LivroCaixaMemoria,
  opcoesCarteira,
  TermosAceiteMemoria,
} from '../../../../../test/falsos/carteira';
import { HubTempoRealFalso } from '../../../../../test/falsos/organizacoes';
import {
  AuditoriaMemoria,
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from '../../../../../test/falsos/provedores.falsos';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import type { AutorLancamento } from '../../dominio/lancamento.entidade';
import type { ReferenciaLancamento } from '../../dominio/referencia-lancamento';
import type { OpcoesCarteira } from '../opcoes-carteira';
import { AceitarTermosCasoDeUso } from './aceitar-termos.caso-de-uso';
import { AjustarSaldoCasoDeUso } from './ajustar-saldo.caso-de-uso';
import { CapturarReservaCasoDeUso } from './capturar-reserva.caso-de-uso';
import { CobrarDiretoCasoDeUso } from './cobrar-direto.caso-de-uso';
import { ConsultarAceiteTermosCasoDeUso } from './consultar-aceite-termos.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from './consultar-saldo.caso-de-uso';
import { CreditarCasoDeUso } from './creditar.caso-de-uso';
import { EstornarCapturaCasoDeUso } from './estornar-captura.caso-de-uso';
import { ExportarExtratoCsvCasoDeUso, TAMANHO_LOTE_CSV } from './exportar-extrato-csv.caso-de-uso';
import { LiberarReservaCasoDeUso } from './liberar-reserva.caso-de-uso';
import { ListarLancamentosDaReferenciaCasoDeUso } from './listar-lancamentos-da-referencia.caso-de-uso';
import { ListarLancamentosCasoDeUso } from './listar-lancamentos.caso-de-uso';
import { MovimentacaoCarteira } from './movimentacao-carteira';
import { ObterCarteiraCasoDeUso } from './obter-carteira.caso-de-uso';
import { ReservarSaldoCasoDeUso } from './reservar-saldo.caso-de-uso';
import { ResumirFinanceiroPeriodoCasoDeUso } from './resumir-financeiro-periodo.caso-de-uso';

const R = (centavos: number): Dinheiro => Dinheiro.deCentavos(BigInt(centavos));
const ORG = 'org-1';
const OUTRA_ORG = 'org-2';
const SISTEMA: AutorLancamento = { tipo: 'SISTEMA', id: null };
const pedido = (id: string): ReferenciaLancamento => ({ tipo: 'PEDIDO', id });
const recarga = (id: string): ReferenciaLancamento => ({ tipo: 'RECARGA', id });

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

async function juntar(linhas: AsyncIterable<string>): Promise<string> {
  let texto = '';
  for await (const parte of linhas) texto += parte;
  return texto;
}

function montar(opcoes: OpcoesCarteira = opcoesCarteira()) {
  const livro = new LivroCaixaMemoria();
  const termos = new TermosAceiteMemoria();
  const transacao = new TransacaoFalsa();
  const tempoReal = new HubTempoRealFalso();
  const geradorId = new GeradorIdSequencial();
  const relogio = new RelogioFalso();
  const auditoria = new AuditoriaMemoria();
  const movimentacao = new MovimentacaoCarteira(
    livro,
    livro,
    transacao,
    tempoReal,
    geradorId,
    relogio,
  );
  const consultarSaldo = new ConsultarSaldoCasoDeUso(livro);
  const consultarTermos = new ConsultarAceiteTermosCasoDeUso(termos, opcoes);
  return {
    livro,
    termos,
    transacao,
    tempoReal,
    relogio,
    auditoria,
    creditar: new CreditarCasoDeUso(movimentacao),
    reservar: new ReservarSaldoCasoDeUso(movimentacao),
    capturar: new CapturarReservaCasoDeUso(movimentacao),
    liberar: new LiberarReservaCasoDeUso(movimentacao),
    cobrarDireto: new CobrarDiretoCasoDeUso(movimentacao),
    estornar: new EstornarCapturaCasoDeUso(movimentacao, auditoria),
    ajustar: new AjustarSaldoCasoDeUso(movimentacao, auditoria, geradorId),
    consultarSaldo,
    consultarTermos,
    obterCarteira: new ObterCarteiraCasoDeUso(consultarSaldo, consultarTermos),
    aceitarTermos: new AceitarTermosCasoDeUso(
      termos,
      opcoes,
      transacao,
      auditoria,
      geradorId,
      relogio,
    ),
    listar: new ListarLancamentosCasoDeUso(livro),
    daReferencia: new ListarLancamentosDaReferenciaCasoDeUso(livro),
    resumir: new ResumirFinanceiroPeriodoCasoDeUso(livro),
    exportar: new ExportarExtratoCsvCasoDeUso(livro, opcoes, relogio),
  };
}

type Kit = ReturnType<typeof montar>;

async function creditar(kit: Kit, centavos: number, id = 'r1', organizacaoId = ORG) {
  return kit.creditar.executar({
    organizacaoId,
    referencia: recarga(id),
    autor: SISTEMA,
    valor: R(centavos),
    descricao: 'Recarga Pix',
  });
}

describe('casos de uso da carteira (spec 004)', () => {
  let kit: Kit;

  beforeEach(() => {
    kit = montar();
  });

  describe('movimentação', () => {
    it('crédito cria a carteira, devolve os saldos e publica carteira.atualizada depois', async () => {
      const saida = await creditar(kit, 10_000);
      expect(saida.saldoDisponivel.centavos).toBe(10_000n);
      expect(saida.saldoReservado.centavos).toBe(0n);
      expect(saida.lancamentoIds).toHaveLength(1);
      expect(kit.tempoReal.publicados).toEqual([
        {
          organizacaoId: ORG,
          evento: {
            tipo: 'carteira.atualizada',
            dados: {
              id: kit.livro.lancamentos[0]?.carteiraId,
              saldoDisponivelCentavos: 10_000,
              saldoReservadoCentavos: 0,
            },
          },
        },
      ]);
    });

    it('RF23: repetir o crédito da mesma recarga devolve o mesmo lançamento sem publicar', async () => {
      const primeira = await creditar(kit, 10_000);
      const segunda = await creditar(kit, 10_000);
      expect(segunda.lancamentoIds).toEqual(primeira.lancamentoIds);
      expect(segunda.saldoDisponivel.centavos).toBe(10_000n);
      expect(kit.livro.lancamentos).toHaveLength(1);
      expect(kit.tempoReal.publicados).toHaveLength(1);
    });

    it('RF12: várias movimentações na mesma transação publicam um só evento, com o saldo final', async () => {
      await creditar(kit, 10_000);
      kit.tempoReal.publicados.length = 0;
      await kit.transacao.emTransacao(async () => {
        await kit.reservar.executar({
          organizacaoId: ORG,
          referencia: pedido('p1'),
          autor: SISTEMA,
          valor: R(500),
          descricao: 'Pedido Silver',
        });
        await kit.capturar.executar({
          organizacaoId: ORG,
          referencia: pedido('p1'),
          autor: SISTEMA,
        });
      });
      expect(kit.tempoReal.publicados).toHaveLength(1);
      expect(kit.tempoReal.publicados[0]?.evento.dados).toMatchObject({
        saldoDisponivelCentavos: 9_500,
        saldoReservadoCentavos: 0,
      });
    });

    it('falha da transação não publica nada nem deixa lançamento visível ao chamador', async () => {
      await creditar(kit, 10_000);
      kit.tempoReal.publicados.length = 0;
      await expect(
        kit.transacao.emTransacao(async () => {
          await kit.reservar.executar({
            organizacaoId: ORG,
            referencia: pedido('p1'),
            autor: SISTEMA,
            valor: R(500),
            descricao: 'Pedido Silver',
          });
          throw new Error('falha depois de reservar');
        }),
      ).rejects.toThrow('falha depois de reservar');
      expect(kit.tempoReal.publicados).toHaveLength(0);
    });

    it('RF05 a RF07: reserva, captura com descrição padrão e liberação de outra reserva', async () => {
      await creditar(kit, 10_000);
      const reserva = await kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        autor: SISTEMA,
        valor: R(800),
        descricao: 'Pedido Silver',
      });
      expect(reserva.saldoDisponivel.centavos).toBe(9_200n);
      expect(reserva.saldoReservado.centavos).toBe(800n);

      const captura = await kit.capturar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        autor: SISTEMA,
      });
      expect(captura.saldoReservado.centavos).toBe(0n);
      expect(kit.livro.lancamentos.at(-1)?.paraProps().descricao).toBe('Valor reservado cobrado');

      await kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido('p2'),
        autor: SISTEMA,
        valor: R(300),
        descricao: 'Pedido Bronze',
      });
      const liberacao = await kit.liberar.executar({
        organizacaoId: ORG,
        referencia: pedido('p2'),
        autor: SISTEMA,
      });
      expect(liberacao.saldoDisponivel.centavos).toBe(9_200n);
      expect(liberacao.saldoReservado.centavos).toBe(0n);
      expect(kit.livro.lancamentos.at(-1)?.paraProps().descricao).toBe('Valor reservado liberado');
    });

    it('captura e liberação aceitam descrição própria', async () => {
      await creditar(kit, 10_000);
      for (const id of ['p1', 'p2']) {
        await kit.reservar.executar({
          organizacaoId: ORG,
          referencia: pedido(id),
          autor: SISTEMA,
          valor: R(100),
          descricao: 'Pedido',
        });
      }
      await kit.capturar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        autor: SISTEMA,
        descricao: 'Pedido Silver concluído',
      });
      await kit.liberar.executar({
        organizacaoId: ORG,
        referencia: pedido('p2'),
        autor: SISTEMA,
        descricao: 'Valor liberado do pedido Silver',
      });
      const descricoes = kit.livro.lancamentos.slice(-2).map((l) => l.paraProps().descricao);
      expect(descricoes).toEqual(['Pedido Silver concluído', 'Valor liberado do pedido Silver']);
    });

    it('RF05: saldo insuficiente recusa com faltaCentavos e não grava nada', async () => {
      await creditar(kit, 1_000);
      const promessa = kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        autor: SISTEMA,
        valor: R(1_350),
        descricao: 'Pedido',
      });
      await expect(promessa).rejects.toMatchObject({
        codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
        extensoes: { faltaCentavos: 350 },
      });
      expect(kit.livro.lancamentos).toHaveLength(1);
    });

    it('RF04: referência usada por outra organização é recusada', async () => {
      await creditar(kit, 1_000);
      await creditar(kit, 1_000, 'r2', OUTRA_ORG);
      await kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        autor: SISTEMA,
        valor: R(100),
        descricao: 'Pedido',
      });
      expect(
        await codigoDoErro(
          kit.reservar.executar({
            organizacaoId: OUTRA_ORG,
            referencia: pedido('p1'),
            autor: SISTEMA,
            valor: R(100),
            descricao: 'Pedido',
          }),
        ),
      ).toBe('CARTEIRA_REFERENCIA_EM_USO');
    });

    it('RF09: cobrança direta grava reserva e captura e baixa o disponível', async () => {
      await creditar(kit, 5_000);
      const saida = await kit.cobrarDireto.executar({
        organizacaoId: ORG,
        referencia: { tipo: 'LANDING_PUBLICACAO', id: 'l1' },
        autor: { tipo: 'USUARIO', id: 'u1' },
        valor: R(1_500),
        descricao: 'Publicação de landing',
      });
      expect(saida.lancamentoIds).toHaveLength(2);
      expect(saida.saldoDisponivel.centavos).toBe(3_500n);
      expect(saida.saldoReservado.centavos).toBe(0n);
    });
  });

  describe('estorno e ajuste', () => {
    beforeEach(async () => {
      await creditar(kit, 10_000);
      await kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        autor: SISTEMA,
        valor: R(800),
        descricao: 'Pedido Silver',
      });
      await kit.capturar.executar({ organizacaoId: ORG, referencia: pedido('p1'), autor: SISTEMA });
    });

    it('RF10: estorno integral devolve o capturado e audita valor, motivo e referência', async () => {
      const saida = await kit.estornar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        motivo: 'Código não chegou',
        autorUsuarioId: 'u-admin',
        ip: '203.0.113.1',
        rastreio: 'req-1',
      });
      expect(saida.saldoDisponivel.centavos).toBe(10_000n);
      expect(kit.auditoria.entradas).toEqual([
        {
          acao: 'carteira.estorno',
          atorTipo: 'USUARIO',
          atorId: 'u-admin',
          organizacaoId: ORG,
          recursoTipo: 'lancamento',
          recursoId: saida.lancamentoIds[0],
          ip: '203.0.113.1',
          rastreio: 'req-1',
          dados: {
            valorCentavos: '800',
            motivo: 'Código não chegou',
            referenciaTipo: 'PEDIDO',
            referenciaId: 'p1',
          },
        },
      ]);
      expect(kit.livro.lancamentos.at(-1)?.paraProps().autor).toEqual({
        tipo: 'USUARIO',
        id: 'u-admin',
      });
    });

    it('RF10 (spec 010, ADR-004): estornos parciais somam até o capturado', async () => {
      const entrada = {
        organizacaoId: ORG,
        referencia: pedido('p1'),
        valor: R(300),
        motivo: 'Estorno parcial',
        autorUsuarioId: 'u-admin',
      };
      const primeira = await kit.estornar.executar(entrada);
      expect(primeira.saldoDisponivel.centavos).toBe(9_500n);
      const segunda = await kit.estornar.executar(entrada);
      expect(segunda.saldoDisponivel.centavos).toBe(9_800n);
      const erro = await kit.estornar.executar(entrada).catch((e: unknown) => e);
      expect(erro).toMatchObject({
        codigo: 'CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO',
        contexto: { restanteCentavos: '200' },
      });
      const resto = await kit.estornar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        motivo: 'Estorno do restante',
        autorUsuarioId: 'u-admin',
      });
      expect(resto.saldoDisponivel.centavos).toBe(10_000n);
      expect(kit.auditoria.entradas).toHaveLength(3);
      expect(kit.auditoria.entradas[0]).not.toHaveProperty('ip');
      expect(kit.auditoria.entradas[0]).not.toHaveProperty('rastreio');
    });

    it('RF10: estorno acima do capturado é recusado', async () => {
      expect(
        await codigoDoErro(
          kit.estornar.executar({
            organizacaoId: ORG,
            referencia: pedido('p1'),
            valor: R(900),
            motivo: 'Valor alto demais',
            autorUsuarioId: 'u-admin',
          }),
        ),
      ).toBe('CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO');
      expect(kit.auditoria.entradas).toHaveLength(0);
    });

    it('RF11: ajuste positivo e negativo com motivo, auditados, cada chamada um ajuste novo', async () => {
      const mais = await kit.ajustar.executar({
        organizacaoId: ORG,
        valor: R(1_000),
        motivo: 'Bônus de boas-vindas',
        autor: { tipo: 'USUARIO', id: 'u-super' },
        ip: '203.0.113.9',
        rastreio: 'req-2',
      });
      expect(mais.saldoDisponivel.centavos).toBe(10_200n);
      const menos = await kit.ajustar.executar({
        organizacaoId: ORG,
        valor: R(-200),
        motivo: 'Correção de lançamento',
        autor: { tipo: 'USUARIO', id: 'u-super' },
      });
      expect(menos.saldoDisponivel.centavos).toBe(10_000n);
      expect(kit.auditoria.entradas.map((entrada) => entrada.dados)).toEqual([
        { valorCentavos: '1000', motivo: 'Bônus de boas-vindas' },
        { valorCentavos: '-200', motivo: 'Correção de lançamento' },
      ]);
      expect(kit.auditoria.entradas[0]).toMatchObject({
        acao: 'carteira.ajuste_manual',
        atorTipo: 'USUARIO',
        atorId: 'u-super',
        ip: '203.0.113.9',
        rastreio: 'req-2',
      });
      expect(kit.auditoria.entradas[1]).not.toHaveProperty('ip');
    });

    it('RF11: ajuste com id fixo e autor SISTEMA é idempotente (seed local)', async () => {
      const entrada = {
        organizacaoId: ORG,
        valor: R(20_000),
        motivo: 'Saldo de teste do ambiente local',
        autor: SISTEMA,
        ajusteId: 'ajuste-seed',
      };
      await kit.ajustar.executar(entrada);
      const repetido = await kit.ajustar.executar(entrada);
      expect(repetido.saldoDisponivel.centavos).toBe(29_200n);
      expect(kit.auditoria.entradas).toHaveLength(1);
      expect(kit.auditoria.entradas[0]).toMatchObject({ atorTipo: 'SISTEMA' });
      expect(kit.auditoria.entradas[0]).not.toHaveProperty('atorId');
    });

    it('RF11: ajuste que deixaria o disponível negativo é recusado', async () => {
      expect(
        await codigoDoErro(
          kit.ajustar.executar({
            organizacaoId: ORG,
            valor: R(-9_201),
            motivo: 'Correção grande',
            autor: { tipo: 'USUARIO', id: 'u-super' },
          }),
        ),
      ).toBe('CARTEIRA_AJUSTE_SALDO_NEGATIVO');
    });
  });

  describe('consultas', () => {
    it('saldo zero para organização sem carteira e saldo atual depois do crédito', async () => {
      const vazio = await kit.consultarSaldo.executar({ organizacaoId: ORG });
      expect(vazio.saldoDisponivel.centavos).toBe(0n);
      expect(vazio.saldoReservado.centavos).toBe(0n);
      await creditar(kit, 2_000);
      const cheio = await kit.consultarSaldo.executar({ organizacaoId: ORG });
      expect(cheio.saldoDisponivel.centavos).toBe(2_000n);
    });

    it('RF13: resumo traz saldos, termos e limites da recarga', async () => {
      await creditar(kit, 2_000);
      const resumo = await kit.obterCarteira.executar({ organizacaoId: ORG, usuarioId: 'u1' });
      expect(resumo.saldoDisponivel.centavos).toBe(2_000n);
      expect(resumo.termos).toEqual({
        versaoAtual: '2026-12-03',
        url: 'https://wabazsms.localhost/termos',
        aceitos: false,
      });
      expect(resumo.recarga.minima.centavos).toBe(1_000n);
      expect(resumo.recarga.maxima.centavos).toBe(200_000n);
    });
  });

  describe('termos', () => {
    it('RF17: aceite da versão atual grava, audita e repetir não duplica', async () => {
      await kit.aceitarTermos.executar({
        usuarioId: 'u1',
        organizacaoId: ORG,
        versao: '2026-12-03',
        ip: '203.0.113.1',
        rastreio: 'req-3',
      });
      await kit.aceitarTermos.executar({
        usuarioId: 'u1',
        organizacaoId: ORG,
        versao: '2026-12-03',
        ip: null,
      });
      expect(kit.termos.aceites).toHaveLength(1);
      expect(kit.auditoria.entradas).toEqual([
        {
          acao: 'carteira.termos_aceitos',
          atorTipo: 'USUARIO',
          atorId: 'u1',
          organizacaoId: ORG,
          recursoTipo: 'termos_aceite',
          recursoId: kit.termos.aceites[0]?.id,
          ip: '203.0.113.1',
          rastreio: 'req-3',
          dados: { versao: '2026-12-03' },
        },
      ]);
      expect((await kit.consultarTermos.executar({ usuarioId: 'u1' })).aceitos).toBe(true);
    });

    it('RF17: aceite sem ip nem rastreio audita sem esses campos', async () => {
      await kit.aceitarTermos.executar({
        usuarioId: 'u1',
        organizacaoId: ORG,
        versao: '2026-12-03',
        ip: null,
      });
      expect(kit.auditoria.entradas[0]).not.toHaveProperty('ip');
      expect(kit.auditoria.entradas[0]).not.toHaveProperty('rastreio');
    });

    it('RF17: versão diferente da atual é recusada', async () => {
      expect(
        await codigoDoErro(
          kit.aceitarTermos.executar({
            usuarioId: 'u1',
            organizacaoId: ORG,
            versao: '2025-01-01',
            ip: null,
          }),
        ),
      ).toBe('CARTEIRA_TERMOS_VERSAO_DESATUALIZADA');
      expect(kit.termos.aceites).toHaveLength(0);
    });
  });

  describe('extrato', () => {
    beforeEach(async () => {
      kit.relogio.atual = new Date('2026-12-01T15:00:00.000Z');
      await creditar(kit, 10_000);
      kit.relogio.atual = new Date('2026-12-02T15:00:00.000Z');
      await kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        autor: SISTEMA,
        valor: R(800),
        descricao: '=HYPERLINK("x")',
      });
      kit.relogio.atual = new Date('2026-12-03T15:00:00.000Z');
      await kit.capturar.executar({ organizacaoId: ORG, referencia: pedido('p1'), autor: SISTEMA });
      await creditar(kit, 1_000, 'r-outra', OUTRA_ORG);
    });

    it('RF14: lista só a organização, do mais novo para o mais antigo, paginado', async () => {
      const pagina = await kit.listar.executar({ organizacaoId: ORG, pagina: 1, tamanho: 2 });
      expect(pagina.total).toBe(3);
      expect(pagina.pagina).toBe(1);
      expect(pagina.tamanho).toBe(2);
      expect(pagina.itens.map((l) => l.tipo)).toEqual(['CAPTURA', 'RESERVA']);
    });

    it('RF14: filtra por tipos e período (dias de São Paulo)', async () => {
      const porTipo = await kit.listar.executar({
        organizacaoId: ORG,
        tipos: ['CREDITO'],
        pagina: 1,
        tamanho: 20,
      });
      expect(porTipo.itens.map((l) => l.tipo)).toEqual(['CREDITO']);
      const porPeriodo = await kit.listar.executar({
        organizacaoId: ORG,
        de: '2026-12-02',
        ate: '2026-12-02',
        pagina: 1,
        tamanho: 20,
      });
      expect(porPeriodo.itens.map((l) => l.tipo)).toEqual(['RESERVA']);
    });

    it('RF14: período inválido é recusado', async () => {
      expect(
        await codigoDoErro(
          kit.listar.executar({
            organizacaoId: ORG,
            de: '2026-12-05',
            ate: '2026-12-01',
            pagina: 1,
            tamanho: 20,
          }),
        ),
      ).toBe('CARTEIRA_PERIODO_INVALIDO');
    });

    it('RF15 e RF16: CSV com BOM, cabeçalho, linhas com \\r\\n e fórmula neutralizada', async () => {
      const extrato = await kit.exportar.executar({ organizacaoId: ORG });
      expect(extrato.nomeArquivo).toBe('extrato-2026-12-03.csv');
      const csv = await juntar(extrato.linhas);
      expect(csv.startsWith('\uFEFFdata;tipo;')).toBe(true);
      const linhas = csv.split('\r\n');
      expect(linhas).toHaveLength(5);
      expect(linhas[4]).toBe('');
      expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
      expect(kit.livro.tamanhosLidos).toEqual([3]);
    });

    it('RF15: lê em lotes de 1000', async () => {
      expect(TAMANHO_LOTE_CSV).toBe(1000);
      for (let i = 0; i < 1001; i += 1) await creditar(kit, 1, `lote-${String(i)}`);
      await juntar((await kit.exportar.executar({ organizacaoId: ORG })).linhas);
      expect(kit.livro.tamanhosLidos).toEqual([1000, 4]);
    });

    it('RF15: extrato acima do limite é recusado antes de gerar', async () => {
      const pequeno = montar(opcoesCarteira({ exportacaoMaximoLinhas: 2 }));
      await creditar(pequeno, 100, 'a');
      await creditar(pequeno, 100, 'b');
      await juntar((await pequeno.exportar.executar({ organizacaoId: ORG })).linhas);
      await creditar(pequeno, 100, 'c');
      expect(await codigoDoErro(pequeno.exportar.executar({ organizacaoId: ORG }))).toBe(
        'CARTEIRA_EXPORTACAO_GRANDE_DEMAIS',
      );
    });
  });

  describe('consultas da plataforma (spec 010)', () => {
    async function capturarPedido(id: string, centavos: number) {
      await kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido(id),
        autor: SISTEMA,
        valor: R(centavos),
        descricao: 'Pedido',
      });
      await kit.capturar.executar({ organizacaoId: ORG, referencia: pedido(id), autor: SISTEMA });
    }

    it('RF29: soma receitas, estornos e ajustes do período a partir do livro-caixa', async () => {
      await creditar(kit, 20_000);
      await capturarPedido('p1', 1_300);
      await capturarPedido('p2', 1_900);
      await kit.reservar.executar({
        organizacaoId: ORG,
        referencia: pedido('p3'),
        autor: SISTEMA,
        valor: R(700),
        descricao: 'Pedido só reservado',
      });
      await kit.cobrarDireto.executar({
        organizacaoId: ORG,
        referencia: { tipo: 'LANDING_PUBLICACAO', id: 'l1' },
        autor: { tipo: 'USUARIO', id: 'u1' },
        valor: R(1_500),
        descricao: 'Publicação de landing',
      });
      await kit.estornar.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
        valor: R(300),
        motivo: 'Estorno parcial',
        autorUsuarioId: 'u-admin',
      });
      const autor: AutorLancamento = { tipo: 'USUARIO', id: 'u-super' };
      await kit.ajustar.executar({
        organizacaoId: ORG,
        valor: R(5_000),
        motivo: 'Bônus de teste',
        autor,
      });
      await kit.ajustar.executar({
        organizacaoId: ORG,
        valor: R(-1_000),
        motivo: 'Erro de lançamento',
        autor,
      });

      const inicio = new Date(kit.relogio.agora().getTime() - 1000);
      const fim = new Date(kit.relogio.agora().getTime() + 1000);
      const resumo = await kit.resumir.executar({ inicio, fim });
      expect({
        receitaPedidos: resumo.receitaPedidos.centavos,
        receitaLandings: resumo.receitaLandings.centavos,
        estornos: resumo.estornos.centavos,
        estornosPedidos: resumo.estornosPedidos.centavos,
        ajustesCredito: resumo.ajustesCredito.centavos,
        ajustesDebito: resumo.ajustesDebito.centavos,
      }).toEqual({
        receitaPedidos: 3_200n,
        receitaLandings: 1_500n,
        estornos: 300n,
        estornosPedidos: 300n,
        ajustesCredito: 5_000n,
        ajustesDebito: 1_000n,
      });
      const vazio = await kit.resumir.executar({ inicio: fim, fim: new Date(fim.getTime() + 1) });
      expect(vazio.receitaPedidos.ehZero()).toBe(true);
    });

    it('RF21: lançamentos de uma referência só da organização informada', async () => {
      await creditar(kit, 5_000);
      await capturarPedido('p1', 1_300);
      const lancamentos = await kit.daReferencia.executar({
        organizacaoId: ORG,
        referencia: pedido('p1'),
      });
      expect(lancamentos.map((lancamento) => lancamento.tipo)).toEqual(['RESERVA', 'CAPTURA']);
      expect(
        await kit.daReferencia.executar({ organizacaoId: OUTRA_ORG, referencia: pedido('p1') }),
      ).toEqual([]);
    });
  });
});
