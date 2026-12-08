import { describe, expect, it, jest } from '@jest/globals';
import { PinoLogger } from 'nestjs-pino';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { AtivacaoWabaMetaAdaptador } from './adaptadores/ativacao-waba-meta.adaptador';
import { CarteiraPedidosAdaptador } from './adaptadores/carteira-pedidos.adaptador';
import { NotificadorPedidosAdaptador } from './adaptadores/notificador-pedidos.adaptador';
import { NumerosAdaptador } from './adaptadores/numeros.adaptador';
import { UsuariosPedidosAdaptador } from './adaptadores/usuarios-pedidos.adaptador';
import {
  EVENTO_CODIGO_RECEBIDO,
  EVENTO_TENTATIVA_ENCERRADA,
  OuvintesProvedoresPedidos,
} from './eventos/ouvintes-provedores';
import {
  AgendadorRotinasPedidos,
  CicloPedidosProcessador,
  type FilaComAgendador,
  ManutencaoPedidosProcessador,
} from './filas/pedidos.processadores';

const logger = (): PinoLogger => new PinoLogger({ pinoHttp: { level: 'silent' } });

/** Caso de uso falso: `executar` é um mock com o retorno dado. */
function casoDeUso(retorno?: unknown) {
  return {
    executar: jest.fn<(entrada?: unknown) => Promise<unknown>>().mockResolvedValue(retorno),
  };
}

/** Passa o falso no lugar do caso de uso real (o construtor só usa `executar`). */
function como(valor: unknown): never {
  return valor as never;
}

function erro(codigo: string): ErroDominio {
  return new ErroDominio({ codigo, tipo: 'REGRA_NEGOCIO', mensagemUsuario: 'x' });
}

const PEDIDO_ID = '0193a3f2-b000-7000-8000-000000000004';
const TENTATIVA_ID = '0193a3f2-b000-7000-8000-000000000005';

describe('CarteiraPedidosAdaptador', () => {
  it('usa a referência { PEDIDO, id } em todos os movimentos', async () => {
    const saldo = Dinheiro.deCentavos(700n);
    const [reservar, capturar, liberar, estornar] = [
      casoDeUso(),
      casoDeUso(),
      casoDeUso(),
      casoDeUso({ lancamentoIds: ['lanc-1'], saldoDisponivel: saldo, saldoReservado: saldo }),
    ];
    const adaptador = new CarteiraPedidosAdaptador(
      como(reservar),
      como(capturar),
      como(liberar),
      como(estornar),
    );
    const movimento = {
      organizacaoId: 'org',
      pedidoId: PEDIDO_ID,
      descricao: 'Pedido Silver: valor reservado',
      autor: { tipo: 'USUARIO' as const, id: 'u' },
    };
    const referencia = { tipo: 'PEDIDO', id: PEDIDO_ID };
    const valor = Dinheiro.deCentavos(1300n);

    await adaptador.reservar({ ...movimento, valor });
    await adaptador.capturar(movimento);
    await adaptador.liberar(movimento);
    expect(
      await adaptador.estornar({
        organizacaoId: 'org',
        pedidoId: PEDIDO_ID,
        valor,
        motivo: 'm',
        autorUsuarioId: 'sa',
        ip: '10.0.0.1',
        rastreio: 'r',
      }),
    ).toEqual({ lancamentoId: 'lanc-1', saldoDisponivel: saldo });
    await adaptador.estornar({
      organizacaoId: 'org',
      pedidoId: PEDIDO_ID,
      valor,
      motivo: 'm',
      autorUsuarioId: 'sa',
    });

    const esperado = {
      organizacaoId: 'org',
      referencia,
      autor: movimento.autor,
      descricao: movimento.descricao,
    };
    expect(reservar.executar).toHaveBeenCalledWith({ ...esperado, valor });
    expect(capturar.executar).toHaveBeenCalledWith(esperado);
    expect(liberar.executar).toHaveBeenCalledWith(esperado);
    expect(estornar.executar).toHaveBeenNthCalledWith(1, {
      organizacaoId: 'org',
      referencia,
      valor,
      motivo: 'm',
      autorUsuarioId: 'sa',
      ip: '10.0.0.1',
      rastreio: 'r',
    });
    expect(estornar.executar).toHaveBeenNthCalledWith(2, {
      organizacaoId: 'org',
      referencia,
      valor,
      motivo: 'm',
      autorUsuarioId: 'sa',
    });
  });
});

describe('NumerosAdaptador', () => {
  const visao = {
    id: TENTATIVA_ID,
    pedidoId: PEDIDO_ID,
    ordem: 1,
    status: 'AGUARDANDO_CODIGO',
    numeroTelefone: '+5511988427310',
    codigo: null,
    codigoRecebidoEm: null,
    cancelavelApos: new Date(0),
    prazoMaximoProvedorEm: new Date(1),
    suportaNovoSms: true,
    novoSmsSolicitadoEm: null,
  };

  function montar() {
    const casos = {
      solicitar: casoDeUso({
        tentativaId: TENTATIVA_ID,
        numeroTelefone: '+5511988427310',
        operadora: 'Vivo',
        cancelavelApos: new Date(0),
        prazoMaximoProvedorEm: new Date(1),
        suportaNovoSms: true,
        ordem: 1,
      }),
      cancelar: casoDeUso({ resultado: 'CANCELAMENTO_PENDENTE' }),
      concluir: casoDeUso({ resultado: 'CONCLUIDA' }),
      novoSms: casoDeUso({ novoSmsSolicitadoEm: new Date(0) }),
      consultar: casoDeUso(visao),
      listar: casoDeUso([visao]),
      disponibilidade: casoDeUso({ BRONZE: true, SILVER: false, GOLD: true }),
    };
    const adaptador = new NumerosAdaptador(
      como(casos.solicitar),
      como(casos.cancelar),
      como(casos.concluir),
      como(casos.novoSms),
      como(casos.consultar),
      como(casos.listar),
      como(casos.disponibilidade),
    );
    return { casos, adaptador };
  }

  const solicitacao = {
    pedidoId: PEDIDO_ID,
    organizacaoId: 'org',
    nivel: 'SILVER' as const,
    ordemTentativa: 1,
    precoVendaCentavos: 1300n,
    prazoOrcamentoEm: new Date(10),
  };

  it('entrega o número sem a operadora; sem número vira null; outro erro passa', async () => {
    const { casos, adaptador } = montar();
    const numero = await adaptador.solicitar(solicitacao);
    expect(numero).toEqual({
      tentativaId: TENTATIVA_ID,
      numeroTelefone: '+5511988427310',
      ordem: 1,
      cancelavelApos: new Date(0),
      prazoMaximoProvedorEm: new Date(1),
      suportaNovoSms: true,
    });
    expect(casos.solicitar.executar).toHaveBeenCalledWith(solicitacao);

    casos.solicitar.executar.mockRejectedValueOnce(erro('PROVEDORES_SEM_NUMERO_DISPONIVEL'));
    expect(await adaptador.solicitar(solicitacao)).toBeNull();
    casos.solicitar.executar.mockRejectedValueOnce(erro('PROVEDORES_INTEGRACAO_INDISPONIVEL'));
    await expect(adaptador.solicitar(solicitacao)).rejects.toThrow(
      'PROVEDORES_INTEGRACAO_INDISPONIVEL',
    );
    casos.solicitar.executar.mockRejectedValueOnce(new Error('rede'));
    await expect(adaptador.solicitar(solicitacao)).rejects.toThrow('rede');
  });

  it('cancela, conclui, pede novo SMS e traduz a recusa do fornecedor', async () => {
    const { casos, adaptador } = montar();
    expect(await adaptador.cancelar(TENTATIVA_ID, 'TROCA')).toBe('CANCELAMENTO_PENDENTE');
    expect(casos.cancelar.executar).toHaveBeenCalledWith({
      tentativaId: TENTATIVA_ID,
      motivo: 'TROCA',
    });
    await adaptador.concluir(TENTATIVA_ID);
    expect(casos.concluir.executar).toHaveBeenCalledWith({ tentativaId: TENTATIVA_ID });
    await adaptador.pedirNovoSms(TENTATIVA_ID);
    expect(casos.novoSms.executar).toHaveBeenCalledWith({ tentativaId: TENTATIVA_ID });

    casos.novoSms.executar.mockRejectedValueOnce(erro('PROVEDORES_NOVO_SMS_INDISPONIVEL'));
    await expect(adaptador.pedirNovoSms(TENTATIVA_ID)).rejects.toThrow(
      'PEDIDO_NOVO_SMS_INDISPONIVEL',
    );
    casos.novoSms.executar.mockRejectedValueOnce(erro('PROVEDORES_INTEGRACAO_INDISPONIVEL'));
    await expect(adaptador.pedirNovoSms(TENTATIVA_ID)).rejects.toThrow(
      'PROVEDORES_INTEGRACAO_INDISPONIVEL',
    );
  });

  it('consulta e lista tentativas sem campos internos, e repassa a disponibilidade', async () => {
    const { casos, adaptador } = montar();
    const esperada = Object.fromEntries(
      Object.entries(visao).filter(([campo]) => campo !== 'novoSmsSolicitadoEm'),
    );
    expect(await adaptador.consultarTentativa(TENTATIVA_ID)).toEqual(esperada);
    expect(await adaptador.listarTentativas(PEDIDO_ID)).toEqual([esperada]);
    expect(casos.listar.executar).toHaveBeenCalledWith({ pedidoId: PEDIDO_ID });

    await adaptador.disponibilidade({ SILVER: 1300n });
    await adaptador.disponibilidade({ SILVER: 1300n }, PEDIDO_ID);
    expect(casos.disponibilidade.executar).toHaveBeenNthCalledWith(1, {
      precosVendaCentavos: { SILVER: 1300n },
    });
    expect(casos.disponibilidade.executar).toHaveBeenNthCalledWith(2, {
      precosVendaCentavos: { SILVER: 1300n },
      pedidoId: PEDIDO_ID,
    });
  });
});

describe('adaptadores de borda', () => {
  it('ativação na WABA repassa ao caso de uso da spec 007', async () => {
    const preparar = casoDeUso(undefined);
    const entrada = {
      organizacaoId: 'org',
      pedidoId: PEDIDO_ID,
      usuarioId: 'u',
      wabaId: 'w',
      nomeExibicao: 'Atlas',
    };
    await new AtivacaoWabaMetaAdaptador(como(preparar)).preparar(entrada);
    expect(preparar.executar).toHaveBeenCalledWith(entrada);
  });

  it('notificação vai para quem criou, com link do pedido', async () => {
    const criar = casoDeUso({ criadas: 1 });
    await new NotificadorPedidosAdaptador(como(criar)).notificar({
      organizacaoId: 'org',
      usuarioId: 'u',
      pedidoId: PEDIDO_ID,
      tipo: 'pedido.expirado',
      titulo: 'Pedido expirado',
      mensagem: 'm',
    });
    expect(criar.executar).toHaveBeenCalledWith({
      organizacaoId: 'org',
      tipo: 'pedido.expirado',
      titulo: 'Pedido expirado',
      mensagem: 'm',
      link: `/pedidos/${PEDIDO_ID}`,
      referencia: { tipo: 'pedido', id: PEDIDO_ID },
      destinatarios: { usuarioIds: ['u'] },
    });
  });

  it('nomes dos usuários sem repetir ids e sem consulta vazia', async () => {
    const buscar = casoDeUso([{ id: 'u1', nome: 'Maria' }]);
    const adaptador = new UsuariosPedidosAdaptador(como(buscar));
    expect(await adaptador.nomes([])).toEqual(new Map());
    expect(buscar.executar).not.toHaveBeenCalled();
    expect(await adaptador.nomes(['u1', 'u1'])).toEqual(new Map([['u1', 'Maria']]));
    expect(buscar.executar).toHaveBeenCalledWith({ ids: ['u1'] });
  });
});

describe('filas', () => {
  it('registra a varredura e a limpeza de códigos como Job Schedulers', async () => {
    const fila = { upsertJobScheduler: jest.fn<FilaComAgendador['upsertJobScheduler']>() };
    await new AgendadorRotinasPedidos(fila, {
      varreduraIntervaloSegundos: 60,
    }).onApplicationBootstrap();
    expect(fila.upsertJobScheduler.mock.calls).toEqual([
      ['varrer-pedidos', { every: 60_000 }, { name: 'varrer-pedidos', opts: { attempts: 1 } }],
      [
        'limpar-codigos',
        { pattern: '15 4 * * *', tz: 'America/Sao_Paulo' },
        { name: 'limpar-codigos', opts: { attempts: 1 } },
      ],
    ]);
  });

  it('fila pedidos-ciclo: fim de tentativa e expiração', async () => {
    const encerrar = casoDeUso('TROCADA');
    const expirar = casoDeUso('EXPIRADO');
    const processador = new CicloPedidosProcessador(como(encerrar), como(expirar), logger());
    expect(
      await processador.process({
        name: 'fim-tentativa',
        id: '1',
        data: { pedidoId: PEDIDO_ID, ordem: 2 },
      }),
    ).toBe('TROCADA');
    expect(encerrar.executar).toHaveBeenCalledWith({
      pedidoId: PEDIDO_ID,
      ordem: 2,
      origem: 'JOB',
    });
    expect(
      await processador.process({ name: 'expirar-pedido', id: '2', data: { pedidoId: PEDIDO_ID } }),
    ).toBe('EXPIRADO');
    expect(await processador.process({ name: 'outra', id: '3', data: {} })).toBe('IGNORADA');
    await expect(
      processador.process({ name: 'fim-tentativa', id: '4', data: { pedidoId: 'x', ordem: 0 } }),
    ).rejects.toThrow();
  });

  it('fila pedidos-manutencao: varredura e limpeza', async () => {
    const resultadoVarredura = {
      criadosResolvidos: 1,
      codigosAplicados: 0,
      prazosVencidos: 2,
      janelasVencidas: 0,
      falhas: 0,
    };
    const processador = new ManutencaoPedidosProcessador(
      como(casoDeUso(resultadoVarredura)),
      como(casoDeUso({ apagados: 3 })),
      logger(),
    );
    expect(await processador.process({ name: 'varrer-pedidos', id: '1', data: {} })).toEqual(
      resultadoVarredura,
    );
    expect(await processador.process({ name: 'limpar-codigos', id: '2', data: {} })).toEqual({
      apagados: 3,
    });
    expect(await processador.process({ name: 'outra', id: '3', data: {} })).toEqual({});
  });
});

describe('OuvintesProvedoresPedidos', () => {
  const evento = { tentativaId: TENTATIVA_ID, pedidoId: PEDIDO_ID, organizacaoId: 'org' };

  it('nomes dos eventos da 005', () => {
    expect(EVENTO_CODIGO_RECEBIDO).toBe('provedores.codigo_recebido');
    expect(EVENTO_TENTATIVA_ENCERRADA).toBe('provedores.tentativa_encerrada');
  });

  it('aplica o código e trata a tentativa encerrada; falha só vai para o log', async () => {
    const registrar = casoDeUso('PRIMEIRO');
    const encerrar = casoDeUso('TROCADA');
    const log = logger();
    const erroLog = jest.spyOn(log, 'error');
    const ouvintes = new OuvintesProvedoresPedidos(como(registrar), como(encerrar), log);

    await ouvintes.aoReceberCodigo(evento);
    await ouvintes.aoEncerrarTentativa(evento);
    expect(registrar.executar).toHaveBeenCalledWith({
      pedidoId: PEDIDO_ID,
      tentativaId: TENTATIVA_ID,
    });
    expect(encerrar.executar).toHaveBeenCalledWith({
      pedidoId: PEDIDO_ID,
      tentativaId: TENTATIVA_ID,
      origem: 'PROVEDOR',
    });

    registrar.executar.mockRejectedValueOnce(new Error('banco'));
    encerrar.executar.mockRejectedValueOnce(new Error('banco'));
    await expect(ouvintes.aoReceberCodigo(evento)).resolves.toBeUndefined();
    await expect(ouvintes.aoEncerrarTentativa(evento)).resolves.toBeUndefined();
    expect(erroLog).toHaveBeenCalledTimes(2);
  });
});
