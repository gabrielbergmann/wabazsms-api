import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroTransicaoTentativa, type PropsTentativa, Tentativa } from './tentativa.entidade';

const T0 = new Date('2026-12-03T12:00:00.000Z');
const depois = (segundos: number): Date => new Date(T0.getTime() + segundos * 1000);

function comprando(): Tentativa {
  return Tentativa.iniciarCompra({
    id: 't1',
    pedidoId: 'p1',
    organizacaoId: 'o1',
    provedorId: 'prov1',
    ordem: 1,
    premium: false,
    agora: T0,
  });
}

function aguardando(mudancas: Partial<PropsTentativa> = {}): Tentativa {
  const tentativa = comprando();
  tentativa.registrarNumero(
    {
      referenciaExterna: 'ref',
      numeroTelefone: '+5511999990000',
      operadora: 'vivo',
      custo: Dinheiro.deCentavos(100n, 'USD'),
      custoBrl: Dinheiro.deCentavos(544n),
      cotacaoMicro: 5_432_100n,
      cancelamentoMinimoSegundos: 120,
      janelaMaximaSegundos: 1200,
    },
    T0,
  );
  return Tentativa.reconstituir({ ...tentativa.dados, ...mudancas });
}

describe('Tentativa', () => {
  it('registra o número com custos e prazos', () => {
    const tentativa = aguardando();
    expect(tentativa.status).toBe('AGUARDANDO_CODIGO');
    expect(tentativa.dados.custoCentavos).toBe(100n);
    expect(tentativa.dados.custoMoeda).toBe('USD');
    expect(tentativa.dados.custoBrlCentavos).toBe(544n);
    expect(tentativa.dados.cancelavelApos).toEqual(depois(120));
    expect(tentativa.dados.prazoMaximoProvedorEm).toEqual(depois(1200));
    expect(() => {
      tentativa.registrarNumero(
        {
          referenciaExterna: 'x',
          numeroTelefone: 'x',
          operadora: null,
          custo: Dinheiro.zero(),
          custoBrl: Dinheiro.zero(),
          cotacaoMicro: null,
          cancelamentoMinimoSegundos: 1,
          janelaMaximaSegundos: 1,
        },
        T0,
      );
    }).toThrow(ErroTransicaoTentativa);
  });

  it('falha de compra e compra incerta só a partir de COMPRANDO', () => {
    const falhou = comprando();
    falhou.registrarFalhaCompra('SEM_NUMERO', T0);
    expect(falhou.status).toBe('FALHOU');
    expect(falhou.dados.motivoFalha).toBe('SEM_NUMERO');
    expect(() => {
      falhou.registrarFalhaCompra('SEM_NUMERO', T0);
    }).toThrow('tentativa em FALHOU, esperado COMPRANDO');

    const incerta = comprando();
    expect(incerta.marcarIncerta(T0)).toBe(true);
    expect(incerta.dados.motivoFalha).toBe('INDISPONIVEL');
    expect(incerta.marcarIncerta(T0)).toBe(false);
  });

  it('registra o primeiro código e os seguintes, ignorando repetido', () => {
    const tentativa = aguardando();
    expect(tentativa.registrarCodigo('111111', 'texto', depois(10))).toEqual({
      mudou: true,
      primeiroCodigo: true,
    });
    expect(tentativa.registrarCodigo('111111', 'texto', depois(20))).toEqual({
      mudou: false,
      primeiroCodigo: false,
    });
    expect(tentativa.registrarCodigo('222222', null, depois(30))).toEqual({
      mudou: true,
      primeiroCodigo: false,
    });
    expect(tentativa.dados.codigoRecebidoEm).toEqual(depois(10));
    expect(tentativa.dados.codigoAtualizadoEm).toEqual(depois(30));
    expect(tentativa.dados.codigo).toBe('222222');
  });

  it('descarta código de tentativa encerrada', () => {
    const tentativa = aguardando({ status: 'CANCELADA' });
    expect(tentativa.registrarCodigo('1', null, T0).mudou).toBe(false);
  });

  it('encerramento pelo provedor depende do estado', () => {
    const aguardandoCodigo = aguardando();
    expect(aguardandoCodigo.encerrarPeloProvedor(T0)).toBe(true);
    expect(aguardandoCodigo.dados.motivoEncerramento).toBe('PROVEDOR');

    const pendente = aguardando({
      status: 'CANCELAMENTO_PENDENTE',
      motivoEncerramento: 'CLIENTE',
    });
    expect(pendente.encerrarPeloProvedor(T0)).toBe(true);
    expect(pendente.status).toBe('CANCELADA');
    expect(pendente.dados.motivoEncerramento).toBe('CLIENTE');

    expect(aguardando({ status: 'CODIGO_RECEBIDO' }).encerrarPeloProvedor(T0)).toBe(false);
  });

  it('cancela de aguardando ou pendente e mantém o motivo original', () => {
    const tentativa = aguardando();
    expect(tentativa.marcarCancelamentoPendente('TROCA', T0)).toBe(true);
    expect(tentativa.marcarCancelamentoPendente('CLIENTE', T0)).toBe(true);
    expect(tentativa.cancelar('CLIENTE', T0)).toBe(true);
    expect(tentativa.dados.motivoEncerramento).toBe('TROCA');
    expect(tentativa.cancelar('CLIENTE', T0)).toBe(false);
    expect(tentativa.marcarCancelamentoPendente('CLIENTE', T0)).toBe(false);

    const direta = aguardando();
    expect(direta.cancelar('EXPIRACAO', T0)).toBe(true);
    expect(direta.dados.motivoEncerramento).toBe('EXPIRACAO');
  });

  it('conclui só com código recebido', () => {
    const tentativa = aguardando();
    expect(tentativa.concluir(T0)).toBe(false);
    tentativa.registrarCodigo('1', null, T0);
    expect(tentativa.concluir(T0)).toBe(true);
    expect(tentativa.status).toBe('CONCLUIDA');
  });

  it('novo SMS soma custo adicional e volta a precisar de consulta', () => {
    const tentativa = aguardando();
    expect(tentativa.precisaConsultar(depois(5))).toBe(true);
    expect(tentativa.podePedirNovoSms(depois(5))).toBe(false);
    expect(() => {
      tentativa.registrarNovoSms(10n, T0);
    }).toThrow(ErroTransicaoTentativa);

    tentativa.registrarCodigo('1', null, depois(10));
    expect(tentativa.precisaConsultar(depois(11))).toBe(false);
    expect(tentativa.podePedirNovoSms(depois(11))).toBe(true);
    tentativa.registrarNovoSms(55n, depois(20));
    tentativa.registrarNovoSms(5n, depois(21));
    expect(tentativa.dados.custoAdicionalBrlCentavos).toBe(60n);
    expect(tentativa.precisaConsultar(depois(22))).toBe(true);
    tentativa.registrarCodigo('2', null, depois(30));
    expect(tentativa.precisaConsultar(depois(31))).toBe(false);
    expect(tentativa.precisaConsultar(depois(1300))).toBe(false);
    expect(tentativa.podePedirNovoSms(depois(1300))).toBe(false);
  });

  it('código sem horário de atualização ainda pede consulta depois do novo SMS', () => {
    const tentativa = aguardando({
      status: 'CODIGO_RECEBIDO',
      novoSmsSolicitadoEm: depois(5),
      codigoAtualizadoEm: null,
    });
    expect(tentativa.precisaConsultar(depois(6))).toBe(true);
  });

  it('sem prazo do fornecedor não está dentro do prazo', () => {
    expect(comprando().dentroDoPrazo(T0)).toBe(false);
  });
});
