import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { dentroDaTolerancia, lerAssinaturaWebhook, manifestoWebhook } from './assinatura-webhook';
import { decidirConciliacao } from './conciliacao';
import { ErroGatewayPix, PagamentosErros } from './pagamentos.erros';
import { RecargaConfirmadaEvento } from './pagamentos.eventos';
import { Recarga, type StatusRecarga } from './recarga.entidade';
import { SITUACOES_COBRANCA, type SituacaoCobranca } from './situacao-cobranca';

const R = (centavos: number): Dinheiro => Dinheiro.deCentavos(BigInt(centavos));
const AGORA = new Date('2026-12-03T12:00:00.000Z');
const DEPOIS = new Date('2026-12-03T12:05:00.000Z');

function nova(valor = 5000): Recarga {
  return Recarga.criar({
    id: 'recarga-1',
    organizacaoId: 'org-1',
    usuarioId: 'u1',
    valor: R(valor),
    adaptador: 'SIMULADO',
    agora: AGORA,
  });
}

const COBRANCA = {
  referenciaGateway: 'ORD01',
  pagamentoGatewayId: 'PAY01',
  copiaECola: '00020126',
  qrCodeBase64: 'iVBOR',
  linkPagamento: 'https://pix.exemplo.dev',
  expiraEm: new Date('2026-12-03T12:30:00.000Z'),
  situacaoGateway: 'action_required/waiting_transfer',
};

describe('Recarga (spec 004)', () => {
  it('RF19: nasce PENDENTE, sem cobrança, nos limites de R$ 10,00 a R$ 2.000,00', () => {
    const recarga = nova(1000);
    expect(recarga.status).toBe('PENDENTE');
    expect(recarga.referenciaGateway).toBeNull();
    expect(recarga.temDadosPix).toBe(false);
    expect(recarga.simulavel).toBe(true);
    expect(recarga.id).toBe('recarga-1');
    expect(recarga.organizacaoId).toBe('org-1');
    expect(recarga.usuarioId).toBe('u1');
    expect(nova(200_000).valor.centavos).toBe(200_000n);
    for (const valor of [999, 200_001]) {
      expect(() => nova(valor)).toThrow(ErroDominio);
    }
    expect(() => nova(999)).toThrow('CARTEIRA_RECARGA_FORA_DO_LIMITE');
  });

  it('registra a cobrança sem trocar a referência já gravada e completa dados que faltavam', () => {
    const recarga = nova();
    recarga.registrarCobranca(
      {
        ...COBRANCA,
        copiaECola: null,
        qrCodeBase64: null,
        linkPagamento: null,
        expiraEm: null,
        pagamentoGatewayId: null,
      },
      AGORA,
    );
    expect(recarga.referenciaGateway).toBe('ORD01');
    expect(recarga.temDadosPix).toBe(false);
    recarga.registrarCobranca({ ...COBRANCA, referenciaGateway: 'OUTRA' }, DEPOIS);
    const props = recarga.paraProps();
    expect(props.referenciaGateway).toBe('ORD01');
    expect(props.copiaECola).toBe('00020126');
    expect(props.pagamentoGatewayId).toBe('PAY01');
    expect(props.atualizadoEm).toBe(DEPOIS);
    recarga.registrarCobranca(
      {
        ...COBRANCA,
        copiaECola: null,
        pagamentoGatewayId: null,
        qrCodeBase64: null,
        linkPagamento: null,
        expiraEm: null,
      },
      DEPOIS,
    );
    expect(recarga.paraProps().copiaECola).toBe('00020126');
  });

  it('transições: confirmar, análise, falhar e expirar', () => {
    const confirmada = nova();
    confirmada.confirmar(R(5000), 'processed/accredited', DEPOIS);
    expect(confirmada.paraProps()).toMatchObject({
      status: 'CONFIRMADA',
      confirmadaEm: DEPOIS,
      situacaoGateway: 'processed/accredited',
    });
    expect(confirmada.simulavel).toBe(false);

    const analise = nova();
    analise.colocarEmAnalise('VALOR_DIVERGENTE', R(4000), 'processed/accredited', DEPOIS);
    expect(analise.paraProps()).toMatchObject({
      status: 'EM_ANALISE',
      motivoAnalise: 'VALOR_DIVERGENTE',
    });
    expect(analise.paraProps().valorPago?.centavos).toBe(4000n);
    analise.colocarEmAnalise('ESTORNADA_APOS_CONFIRMAR', null, 'refunded/refunded', DEPOIS);
    expect(analise.paraProps().valorPago?.centavos).toBe(4000n);

    const falha = nova();
    falha.registrarCobranca(COBRANCA, AGORA);
    falha.falhar(null, DEPOIS);
    expect(falha.paraProps()).toMatchObject({
      status: 'FALHOU',
      situacaoGateway: 'action_required/waiting_transfer',
    });
    falha.falhar('failed/rejected', DEPOIS);
    expect(falha.paraProps().situacaoGateway).toBe('failed/rejected');

    const expirada = nova();
    expirada.expirar('expired/expired', DEPOIS);
    expect(expirada.status).toBe('EXPIRADA');
  });

  it('reconstitui com os dados gravados; adaptador real nunca é simulável', () => {
    const recarga = Recarga.reconstituir({ ...nova().paraProps(), adaptador: 'MERCADO_PAGO' });
    expect(recarga.adaptador).toBe('MERCADO_PAGO');
    expect(recarga.simulavel).toBe(false);
  });
});

describe('decidirConciliacao (fluxo 4, ADR-009)', () => {
  const decidir = (
    status: StatusRecarga,
    situacao: SituacaoCobranca,
    valorPago: number | null = 5000,
  ) => decidirConciliacao(status, R(5000), situacao, valorPago === null ? null : R(valorPago));

  it('RF22 e RF25: paga com o valor certo credita, inclusive expirada ou falha', () => {
    for (const status of ['PENDENTE', 'EXPIRADA', 'FALHOU'] as const) {
      expect(decidir(status, 'PAGA')).toEqual({ acao: 'CREDITAR', valorPago: R(5000) });
    }
    expect(decidir('CONFIRMADA', 'PAGA')).toEqual({ acao: 'NADA' });
  });

  it('RF26: valor divergente ou ausente vai para análise', () => {
    expect(decidir('PENDENTE', 'PAGA', 4999)).toEqual({
      acao: 'ANALISE',
      motivo: 'VALOR_DIVERGENTE',
    });
    expect(decidir('PENDENTE', 'PAGA', null)).toEqual({
      acao: 'ANALISE',
      motivo: 'VALOR_DIVERGENTE',
    });
  });

  it('RF26: devolução ou contestação de confirmada vai para análise; das outras, falha', () => {
    expect(decidir('CONFIRMADA', 'ESTORNADA')).toEqual({
      acao: 'ANALISE',
      motivo: 'ESTORNADA_APOS_CONFIRMAR',
    });
    expect(decidir('CONFIRMADA', 'CONTESTADA')).toEqual({
      acao: 'ANALISE',
      motivo: 'CONTESTADA_APOS_CONFIRMAR',
    });
    expect(decidir('PENDENTE', 'ESTORNADA')).toEqual({ acao: 'FALHAR' });
    expect(decidir('EXPIRADA', 'CONTESTADA')).toEqual({ acao: 'FALHAR' });
    expect(decidir('FALHOU', 'ESTORNADA')).toEqual({ acao: 'NADA' });
  });

  it('RF27: expirada ou cancelada expira só a pendente; falha só a pendente', () => {
    expect(decidir('PENDENTE', 'EXPIRADA')).toEqual({ acao: 'EXPIRAR' });
    expect(decidir('PENDENTE', 'CANCELADA')).toEqual({ acao: 'EXPIRAR' });
    expect(decidir('CONFIRMADA', 'EXPIRADA')).toEqual({ acao: 'NADA' });
    expect(decidir('PENDENTE', 'FALHOU')).toEqual({ acao: 'FALHAR' });
    expect(decidir('EXPIRADA', 'FALHOU')).toEqual({ acao: 'NADA' });
  });

  it('toda situação tem decisão', () => {
    for (const situacao of SITUACOES_COBRANCA) {
      expect(decidir('PENDENTE', situacao).acao).toEqual(expect.any(String));
    }
  });

  it('aguardando não muda nada; em análise só sai pela mão do Super Admin', () => {
    expect(decidir('PENDENTE', 'AGUARDANDO')).toEqual({ acao: 'NADA' });
    expect(decidir('EM_ANALISE', 'PAGA')).toEqual({ acao: 'NADA' });
  });
});

describe('assinatura do webhook do Mercado Pago (RF21)', () => {
  it('lê ts e v1 com espaços e em qualquer ordem', () => {
    expect(lerAssinaturaWebhook('ts=1704908010, v1=ABCdef01')).toEqual({
      ts: '1704908010',
      v1: 'abcdef01',
    });
    expect(lerAssinaturaWebhook('v1=00ff,ts=1')).toEqual({ ts: '1', v1: '00ff' });
  });

  it('recusa cabeçalho ausente, incompleto ou fora do formato', () => {
    for (const cabecalho of [
      undefined,
      '',
      'ts=1',
      'v1=ab',
      'ts=abc,v1=ab',
      'ts=1,v1=xyz',
      '=1,ts',
      'lixo',
    ]) {
      expect(lerAssinaturaWebhook(cabecalho)).toBeNull();
    }
  });

  it('manifesto com id em minúsculas quando alfanumérico e sem trechos ausentes', () => {
    expect(manifestoWebhook('ORD01ABC', 'req-1', '1704908010')).toBe(
      'id:ord01abc;request-id:req-1;ts:1704908010;',
    );
    expect(manifestoWebhook('ORD-01', undefined, '1')).toBe('id:ORD-01;ts:1;');
    expect(manifestoWebhook(undefined, 'req-1', '1')).toBe('request-id:req-1;ts:1;');
    expect(manifestoWebhook('', '', '1')).toBe('ts:1;');
  });

  it('tolerância de 300 s com ts em segundos ou milissegundos', () => {
    const agora = new Date('2026-12-03T12:00:00.000Z');
    const segundos = String(agora.getTime() / 1000);
    expect(dentroDaTolerancia(segundos, agora, 300)).toBe(true);
    expect(dentroDaTolerancia(String(agora.getTime() - 300_000), agora, 300)).toBe(true);
    expect(dentroDaTolerancia(String(agora.getTime() - 300_001), agora, 300)).toBe(false);
    expect(dentroDaTolerancia(String(agora.getTime() / 1000 + 301), agora, 300)).toBe(false);
  });
});

describe('erros e evento', () => {
  it('catálogo com códigos e tipos do contrato', () => {
    expect(PagamentosErros.recargaForaDoLimite()).toMatchObject({
      codigo: 'CARTEIRA_RECARGA_FORA_DO_LIMITE',
      tipo: 'VALIDACAO',
    });
    expect(PagamentosErros.termosNaoAceitos().tipo).toBe('REGRA_NEGOCIO');
    expect(PagamentosErros.cobrancaIndisponivel()).toMatchObject({
      codigo: 'PAGAMENTO_COBRANCA_INDISPONIVEL',
      tipo: 'INTEGRACAO',
      contexto: {},
    });
    expect(PagamentosErros.recargaNaoEncontrada().tipo).toBe('NAO_ENCONTRADO');
    expect(PagamentosErros.simulacaoIndisponivel().tipo).toBe('NAO_ENCONTRADO');
    expect(PagamentosErros.recargaNaoPendente().tipo).toBe('CONFLITO');
    expect(PagamentosErros.webhookAssinaturaInvalida('HORARIO')).toMatchObject({
      tipo: 'NAO_AUTENTICADO',
      contexto: { motivo: 'HORARIO' },
    });
    expect(PagamentosErros.semOrganizacaoAtiva().codigo).toBe('ACESSO_SEM_ORGANIZACAO_ATIVA');
    const erro = new ErroGatewayPix('consultar', true, 'HTTP 503');
    expect(erro).toMatchObject({ operacao: 'consultar', temporario: true, detalhe: 'HTTP 503' });
    expect(erro.message).toBe('gateway Pix consultar: HTTP 503');
  });

  it('evento carteira.recarga_confirmada com os dados do contrato', () => {
    const evento = new RecargaConfirmadaEvento('r1', 'org-1', 'u1', 5000n, 23_000n, AGORA);
    expect(evento.nome).toBe('carteira.recarga_confirmada');
    expect(evento.confirmadaEm).toBe(AGORA);
    expect(evento).toMatchObject({ valorCentavos: 5000n, saldoDisponivelCentavos: 23_000n });
  });
});
