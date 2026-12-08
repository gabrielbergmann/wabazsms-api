import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { Pedido } from './pedido.entidade';

const AGORA = new Date('2026-12-03T12:00:00.000Z');

function emSegundos(segundos: number): Date {
  return new Date(AGORA.getTime() + segundos * 1000);
}

function novoPedido(mudancas: { chaveApiId?: string | null; tentativasMaximas?: number } = {}) {
  return Pedido.criar({
    id: '0193a3f2-b000-7000-8000-000000000004',
    organizacaoId: '0193a3f2-b000-7000-8000-000000000001',
    usuarioId: '0193a3f2-b000-7000-8000-000000000002',
    chaveApiId: mudancas.chaveApiId ?? null,
    nivel: 'SILVER',
    preco: Dinheiro.deCentavos(1300n),
    tentativasMaximas: mudancas.tentativasMaximas ?? 2,
    janelaSegundos: 1200,
    ativacaoWaba: null,
    agora: AGORA,
  });
}

const NUMERO = {
  tentativaId: 'tentativa-1',
  numeroTelefone: '+5511988427310',
  ordem: 1,
  cancelavelApos: emSegundos(121),
  prazoTentativaEm: emSegundos(601),
  suportaNovoSms: true,
};

function aguardando(mudancas: { tentativasMaximas?: number } = {}): Pedido {
  const pedido = novoPedido(mudancas);
  pedido.registrarNumero(NUMERO, emSegundos(1));
  pedido.retirarRegistros();
  return pedido;
}

function comCodigo(): Pedido {
  const pedido = aguardando();
  pedido.registrarCodigo('123456', 'tentativa-1', emSegundos(30));
  pedido.retirarRegistros();
  return pedido;
}

function tipos(pedido: Pedido): string[] {
  return pedido.retirarRegistros().linhaDoTempo.map((etapa) => etapa.tipo);
}

describe('Pedido', () => {
  it('nasce CRIADO com janela de 20 minutos, preço congelado e aceite registrado', () => {
    const pedido = novoPedido();
    const props = pedido.paraProps();
    expect(props.status).toBe('CRIADO');
    expect(props.janelaExpiraEm).toEqual(emSegundos(1200));
    expect(props.aceiteVendaConcluidaEm).toEqual(AGORA);
    expect(pedido.preco.centavos).toBe(1300n);
    expect(pedido.origem).toBe('APP');
    expect(pedido.temCaptura).toBe(false);
    expect(pedido.temTentativaSobrando).toBe(true);
    expect(tipos(pedido)).toEqual(['CRIADO']);
    expect(novoPedido({ chaveApiId: 'chave' }).origem).toBe('API');
  });

  it('expõe os campos pelos getters e reconstitui a partir das props', () => {
    const pedido = aguardando();
    const copia = Pedido.reconstituir(pedido.paraProps());
    expect(copia.id).toBe(pedido.id);
    expect(copia.organizacaoId).toBe('0193a3f2-b000-7000-8000-000000000001');
    expect(copia.usuarioId).toBe('0193a3f2-b000-7000-8000-000000000002');
    expect(copia.nivel).toBe('SILVER');
    expect(copia.numeroTelefone).toBe('+5511988427310');
    expect(copia.tentativaAtualId).toBe('tentativa-1');
    expect(copia.tentativaAtualOrdem).toBe(1);
    expect(copia.tentativasMaximas).toBe(2);
    expect(copia.criadoEm).toEqual(AGORA);
    expect(copia.janelaExpiraEm).toEqual(emSegundos(1200));
    expect(copia.tentativaPrazoEm).toEqual(emSegundos(601));
    expect(copia.ativacaoWaba).toBeNull();
  });

  describe('número', () => {
    it('primeiro número leva a AGUARDANDO_CODIGO e publica o evento', () => {
      const pedido = novoPedido();
      pedido.retirarRegistros();
      pedido.registrarNumero(NUMERO, emSegundos(1));
      const { linhaDoTempo, eventos } = pedido.retirarRegistros();
      expect(pedido.status).toBe('AGUARDANDO_CODIGO');
      expect(linhaDoTempo.map((etapa) => etapa.tipo)).toEqual([
        'NUMERO_OBTIDO',
        'AGUARDANDO_CODIGO',
      ]);
      expect(linhaDoTempo[0]?.dados).toEqual({
        numeroTelefone: '+5511988427310',
        ordemTentativa: 1,
      });
      expect(eventos.map((evento) => evento.nome)).toEqual(['pedido.numero_obtido']);
    });

    it('troca de fornecedor registra NOVO_NUMERO', () => {
      const pedido = aguardando();
      pedido.registrarNumero(
        { ...NUMERO, tentativaId: 'tentativa-2', ordem: 2, numeroTelefone: '+5521999990000' },
        emSegundos(602),
      );
      expect(tipos(pedido)).toEqual(['NOVO_NUMERO']);
      expect(pedido.tentativaAtualOrdem).toBe(2);
      expect(pedido.temTentativaSobrando).toBe(false);
    });

    it('recusa número fora de ordem ou em pedido encerrado', () => {
      const pedido = aguardando();
      expect(() => {
        pedido.registrarNumero(NUMERO, emSegundos(2));
      }).toThrow('ordem maior');
      pedido.expirar(emSegundos(1200));
      expect(() => {
        pedido.registrarNumero({ ...NUMERO, ordem: 2 }, emSegundos(2));
      }).toThrow('EXPIRADO');
    });

    it('estende o prazo só para frente e só aguardando', () => {
      const pedido = aguardando();
      expect(pedido.estenderTentativa(emSegundos(500), emSegundos(5))).toBe(false);
      expect(pedido.estenderTentativa(emSegundos(1200), emSegundos(5))).toBe(true);
      expect(pedido.tentativaPrazoEm).toEqual(emSegundos(1200));
      expect(novoPedido().estenderTentativa(emSegundos(1200), emSegundos(5))).toBe(false);
      const semPrazo = Pedido.reconstituir({
        ...aguardando().paraProps(),
        tentativaPrazoEm: null,
      });
      expect(semPrazo.estenderTentativa(emSegundos(900), emSegundos(5))).toBe(true);
    });
  });

  describe('código', () => {
    it('primeiro código da tentativa atual muda para CODIGO_RECEBIDO', () => {
      const pedido = aguardando();
      expect(pedido.registrarCodigo('123456', 'tentativa-1', emSegundos(30))).toBe('PRIMEIRO');
      const { linhaDoTempo, eventos } = pedido.retirarRegistros();
      expect(linhaDoTempo.map((etapa) => etapa.tipo)).toEqual(['CODIGO_RECEBIDO']);
      expect(linhaDoTempo[0]?.dados).toEqual({});
      expect(eventos).toEqual([
        expect.objectContaining({ nome: 'pedido.codigo_recebido', primeiroCodigo: true }),
      ]);
      expect(pedido.temCaptura).toBe(true);
      expect(pedido.paraProps().codigoRecebido).toBe('123456');
    });

    it('código diferente depois é novo SMS; repetido ou de outra tentativa é ignorado', () => {
      const pedido = comCodigo();
      expect(pedido.registrarCodigo('123456', 'tentativa-1', emSegundos(40))).toBe('IGNORADO');
      expect(pedido.registrarCodigo('654321', 'outra', emSegundos(40))).toBe('IGNORADO');
      expect(pedido.registrarCodigo('654321', 'tentativa-1', emSegundos(90))).toBe('NOVO');
      const { linhaDoTempo, eventos } = pedido.retirarRegistros();
      expect(linhaDoTempo.map((etapa) => etapa.tipo)).toEqual(['NOVO_CODIGO_RECEBIDO']);
      expect(eventos).toEqual([expect.objectContaining({ primeiroCodigo: false })]);
      expect(novoPedido().registrarCodigo('1', 'tentativa-1', emSegundos(1))).toBe('IGNORADO');
    });
  });

  describe('cancelamento', () => {
    it('cliente cancela depois do tempo mínimo', () => {
      const pedido = aguardando();
      expect(pedido.podeCancelar(emSegundos(60))).toBe(false);
      expect(() => {
        pedido.garantirCancelavelPeloCliente(emSegundos(60));
      }).toThrow(
        expect.objectContaining({
          codigo: 'PEDIDO_CANCELAMENTO_ANTES_DO_TEMPO',
          extensoes: { cancelavelApos: emSegundos(121).toISOString() },
        }),
      );
      expect(pedido.podeCancelar(emSegundos(121))).toBe(true);
      pedido.garantirCancelavelPeloCliente(emSegundos(121));
      expect(pedido.cancelar('CLIENTE', emSegundos(121))).toBe(true);
      const { linhaDoTempo, eventos } = pedido.retirarRegistros();
      expect(linhaDoTempo).toEqual([
        { tipo: 'CANCELADO', ocorridoEm: emSegundos(121), dados: { motivo: 'CLIENTE' } },
      ]);
      expect(eventos).toEqual([expect.objectContaining({ nome: 'pedido.cancelado' })]);
      expect(pedido.paraProps()).toMatchObject({
        status: 'CANCELADO',
        motivoCancelamento: 'CLIENTE',
        finalizadoEm: emSegundos(121),
      });
    });

    it('sem cancelavelApos o cliente pode cancelar logo', () => {
      const pedido = Pedido.reconstituir({ ...aguardando().paraProps(), cancelavelApos: null });
      expect(pedido.podeCancelar(AGORA)).toBe(false);
      expect(() => {
        pedido.garantirCancelavelPeloCliente(AGORA);
      }).not.toThrow();
    });

    it('recusa cancelar fora de AGUARDANDO_CODIGO', () => {
      expect(() => {
        comCodigo().garantirCancelavelPeloCliente(emSegundos(200));
      }).toThrow('PEDIDO_CANCELAMENTO_NAO_PERMITIDO');
      expect(comCodigo().cancelar('CLIENTE', emSegundos(200))).toBe(false);
      expect(novoPedido().cancelar('CLIENTE', AGORA)).toBe(false);
    });

    it('pedido CRIADO sem número é cancelado por falta de número', () => {
      const pedido = novoPedido();
      expect(pedido.cancelar('SEM_NUMERO_DISPONIVEL', emSegundos(10))).toBe(true);
      expect(pedido.status).toBe('CANCELADO');
    });
  });

  describe('fim da janela', () => {
    it('expira só aguardando o código', () => {
      const pedido = aguardando();
      expect(pedido.janelaRestanteSegundos(emSegundos(1100))).toBe(100);
      expect(pedido.janelaEncerrada(emSegundos(1199))).toBe(false);
      expect(pedido.expirar(emSegundos(1200))).toBe(true);
      expect(pedido.janelaRestanteSegundos(emSegundos(1300))).toBe(0);
      expect(tipos(pedido)).toEqual(['EXPIRADO']);
      expect(pedido.expirar(emSegundos(1300))).toBe(false);
    });

    it('conclui só com código recebido', () => {
      const pedido = comCodigo();
      expect(pedido.concluir(emSegundos(1200))).toBe(true);
      const { eventos } = pedido.retirarRegistros();
      expect(eventos).toEqual([expect.objectContaining({ nome: 'pedido.concluido' })]);
      expect(pedido.status).toBe('CONCLUIDO');
      expect(pedido.temCaptura).toBe(true);
      expect(aguardando().concluir(emSegundos(1200))).toBe(false);
    });
  });

  describe('novo SMS', () => {
    it('permite com código, janela aberta, suporte e intervalo cumprido', () => {
      const pedido = comCodigo();
      expect(pedido.podeSolicitarNovoSms(emSegundos(60), 60)).toBe(true);
      pedido.registrarNovoSms(emSegundos(60), 60);
      expect(tipos(pedido)).toEqual(['NOVO_SMS_SOLICITADO']);
      expect(pedido.podeSolicitarNovoSms(emSegundos(100), 60)).toBe(false);
      expect(() => {
        pedido.garantirNovoSms(emSegundos(100), 60);
      }).toThrow(expect.objectContaining({ contexto: { motivo: 'INTERVALO' } }));
      expect(pedido.podeSolicitarNovoSms(emSegundos(120), 60)).toBe(true);
    });

    it.each([
      ['ESTADO', () => aguardando(), 60],
      ['JANELA_ENCERRADA', () => comCodigo(), 1200],
      [
        'NAO_SUPORTADO',
        () => Pedido.reconstituir({ ...comCodigo().paraProps(), suportaNovoSms: false }),
        60,
      ],
    ])('recusa por %s', (motivo, criar, segundos) => {
      expect(() => {
        criar().registrarNovoSms(emSegundos(segundos), 60);
      }).toThrow(
        expect.objectContaining({ codigo: 'PEDIDO_NOVO_SMS_INDISPONIVEL', contexto: { motivo } }),
      );
    });
  });

  describe('estorno e retenção', () => {
    it('estorna o pedido capturado em uma ou várias vezes até o preço, sem mudar o status', () => {
      const pedido = comCodigo();
      const preco = pedido.preco.centavos;
      expect(pedido.valorCapturado.centavos).toBe(preco);
      pedido.registrarEstorno(Dinheiro.deCentavos(500n), emSegundos(2000));
      const { linhaDoTempo, eventos } = pedido.retirarRegistros();
      expect(linhaDoTempo[0]?.dados).toEqual({ valorCentavos: '500' });
      expect(eventos).toEqual([
        expect.objectContaining({ nome: 'pedido.estornado', valorCentavos: 500 }),
      ]);
      expect(pedido.status).toBe('CODIGO_RECEBIDO');
      expect(pedido.valorEstornado.centavos).toBe(500n);
      expect(pedido.valorEstornavel.centavos).toBe(preco - 500n);
      expect(() => {
        pedido.registrarEstorno(Dinheiro.deCentavos(preco), emSegundos(2001));
      }).toThrow(
        expect.objectContaining({
          codigo: 'PEDIDO_ESTORNO_ACIMA_DO_ESTORNAVEL',
          contexto: { maximoEstornavelCentavos: (preco - 500n).toString() },
        }),
      );
      expect(() => {
        pedido.registrarEstorno(Dinheiro.zero(), emSegundos(2001));
      }).toThrow('PEDIDO_ESTORNO_ACIMA_DO_ESTORNAVEL');
      pedido.registrarEstorno(Dinheiro.deCentavos(preco - 500n), emSegundos(2002));
      expect(pedido.paraProps()).toMatchObject({
        estorno: Dinheiro.deCentavos(preco),
        estornadoEm: emSegundos(2002),
      });
      expect(() => {
        pedido.registrarEstorno(Dinheiro.deCentavos(1n), emSegundos(2003));
      }).toThrow('PEDIDO_ESTORNO_NAO_PERMITIDO');
      expect(aguardando().valorCapturado.ehZero()).toBe(true);
      expect(() => {
        aguardando().registrarEstorno(Dinheiro.deCentavos(1n), AGORA);
      }).toThrow('PEDIDO_ESTORNO_NAO_PERMITIDO');
    });

    it('apaga o código uma vez', () => {
      const pedido = comCodigo();
      expect(pedido.apagarCodigo(emSegundos(5000))).toBe(true);
      expect(pedido.paraProps()).toMatchObject({
        codigoRecebido: null,
        codigoApagadoEm: emSegundos(5000),
      });
      expect(pedido.apagarCodigo(emSegundos(5001))).toBe(false);
    });
  });
});
