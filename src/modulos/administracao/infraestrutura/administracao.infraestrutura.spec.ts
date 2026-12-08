import { describe, expect, it, jest } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import type { AtorPlataforma } from '../aplicacao/ator-plataforma';
import { AuditoriaPlataformaAdaptador } from './adaptadores/auditoria-plataforma.adaptador';
import { CarteiraPlataformaAdaptador } from './adaptadores/carteira-plataforma.adaptador';
import { aoRecusar, data } from './adaptadores/erros-donos';
import { IntegracoesPlataformaAdaptador } from './adaptadores/integracoes-plataforma.adaptador';
import { LandingsPlataformaAdaptador } from './adaptadores/landings-plataforma.adaptador';
import { OrganizacoesPlataformaAdaptador } from './adaptadores/organizacoes-plataforma.adaptador';
import { PedidosPlataformaAdaptador } from './adaptadores/pedidos-plataforma.adaptador';
import { ProvedoresPlataformaAdaptador } from './adaptadores/provedores-plataforma.adaptador';
import { RecargasPlataformaAdaptador } from './adaptadores/recargas-plataforma.adaptador';
import { UsuariosPlataformaAdaptador } from './adaptadores/usuarios-plataforma.adaptador';

// Adaptadores da plataforma sobre casos de uso falsos dos donos: conferem o que cada um pede ao
// dono, a tradução das respostas e os "não encontrado" que viram `null`/`false`.

/** Caso de uso falso: `executar` é um mock com o retorno dado. */
function casoDeUso(retorno?: unknown) {
  return {
    executar: jest.fn<(entrada?: unknown) => Promise<unknown>>().mockResolvedValue(retorno),
  };
}

/** Caso de uso falso que recusa com o código dado. */
function recusa(codigo: string) {
  return {
    executar: jest.fn<(entrada?: unknown) => Promise<unknown>>().mockRejectedValue(erro(codigo)),
  };
}

/** Passa o falso no lugar do caso de uso real (o construtor só usa `executar`). */
function como(valor: unknown): never {
  return valor as never;
}

function erro(codigo: string): ErroDominio {
  return new ErroDominio({ codigo, tipo: 'NAO_ENCONTRADO', mensagemUsuario: 'x' });
}

const ATOR: AtorPlataforma = { usuarioId: 'sa', ip: '203.0.113.9', rastreio: 'r-1' };
const SEM_REDE: AtorPlataforma = { usuarioId: 'sa' };
const DATA = new Date('2026-12-01T10:00:00.000Z');
const reais = (centavos: number): Dinheiro => Dinheiro.deCentavosNumero(centavos);

describe('erros dos donos', () => {
  it('aoRecusar troca só os códigos informados; o resto sobe', async () => {
    expect(await aoRecusar(Promise.resolve(1), ['X'], null)).toBe(1);
    expect(await aoRecusar(Promise.reject(erro('X')), ['X'], null)).toBeNull();
    await expect(aoRecusar(Promise.reject(erro('Y')), ['X'], null)).rejects.toThrow('Y');
    await expect(aoRecusar(Promise.reject(new Error('fora')), ['X'], null)).rejects.toThrow('fora');
  });

  it('data converte texto ISO e mantém null', () => {
    expect(data('2026-12-01T10:00:00.000Z')).toEqual(DATA);
    expect(data(null)).toBeNull();
  });
});

describe('ProvedoresPlataformaAdaptador (005)', () => {
  function montar() {
    const casos = {
      listar: casoDeUso([
        {
          id: 'p1',
          codigo: 'SMS24H',
          nome: 'sms24h',
          configurado: true,
          ativo: true,
          prioridade: 10,
          credencialConfigurada: true,
          saldo: {
            valorCentavos: 100,
            moeda: 'USD',
            valorBrlCentavos: 543,
            lidoEm: '2026-12-01T10:00:00.000Z',
          },
          retiradoAte: '2026-12-01T11:00:00.000Z',
          motivoRetirada: 'Falhas seguidas',
          taxaEntrega: { percentual: 90, amostra: 10, origem: 'MEDIDA' },
        },
        {
          id: null,
          codigo: 'SVN',
          nome: 'svn',
          configurado: false,
          ativo: false,
          prioridade: 20,
          credencialConfigurada: false,
          saldo: null,
          retiradoAte: null,
          motivoRetirada: null,
          taxaEntrega: { percentual: null, amostra: 0, origem: 'PADRAO' },
        },
      ]),
      ativar: casoDeUso(),
      desativar: casoDeUso(),
      prioridade: casoDeUso(),
      configurar: casoDeUso({ atualizadoEm: DATA }),
      saldo: casoDeUso({ solicitadoEm: DATA }),
      resumir: casoDeUso([]),
      tentativas: casoDeUso({
        itens: [2, 1].map((ordem) => ({
          id: `t${String(ordem)}`,
          ordem,
          provedor: 'SMS24H',
          status: 'CONCLUIDA',
          motivoEncerramento: null,
          motivoFalha: null,
          numeroTelefone: null,
          operadora: null,
          custoCentavos: 50,
          custoMoeda: 'USD',
          cotacao: '5.430000',
          custoBrlCentavos: 272,
          custoAdicionalBrlCentavos: 0,
          codigoRecebido: ordem === 2,
          codigoRecebidoEm: ordem === 2 ? '2026-12-01T10:02:00.000Z' : null,
          criadoEm: '2026-12-01T10:00:00.000Z',
          finalizadaEm: null,
        })),
      }),
      resumirTentativas: casoDeUso(
        new Map([['pedido-1', { tentativas: 2, custoBrlCentavos: 600n, provedorFinal: null }]]),
      ),
      cotacao: casoDeUso({
        cotacao: { formatar: () => '5.430000', dataTexto: () => '2026-12-02', origem: 'AMBIENTE' },
        desatualizada: true,
      }),
      registrarCotacao: casoDeUso(),
    };
    const adaptador = new ProvedoresPlataformaAdaptador(
      como(casos.listar),
      como(casos.ativar),
      como(casos.desativar),
      como(casos.prioridade),
      como(casos.configurar),
      como(casos.saldo),
      como(casos.resumir),
      como(casos.tentativas),
      como(casos.resumirTentativas),
      como(casos.cotacao),
      como(casos.registrarCotacao),
    );
    return { casos, adaptador };
  }

  it('lista com os nomes da plataforma e datas convertidas', async () => {
    const { adaptador } = montar();
    const [sms, svn] = await adaptador.listar();
    expect(sms).toMatchObject({
      credenciaisConfiguradas: true,
      foraDoRoteamentoAte: new Date('2026-12-01T11:00:00.000Z'),
      saldo: { valorBrlCentavos: 543, lidoEm: DATA },
    });
    expect(svn).toMatchObject({ credenciaisConfiguradas: false, saldo: null });
    expect(svn?.foraDoRoteamentoAte).toBeNull();
  });

  it('repassa ativação, prioridade, credenciais, saldo, período e cotação', async () => {
    const { casos, adaptador } = montar();
    await adaptador.ativar('SVN', ATOR);
    await adaptador.desativar('SVN', ATOR);
    await adaptador.definirPrioridade('SVN', 5, ATOR);
    expect(
      await adaptador.gravarCredenciais('SVN', { credencial: 'c', segredoWebhook: 's' }, ATOR),
    ).toEqual({ atualizadoEm: DATA });
    expect(await adaptador.solicitarSaldo('SVN')).toEqual({ solicitadoEm: DATA });
    await adaptador.resumirPeriodo({ inicio: DATA, fim: DATA });
    await adaptador.registrarCotacao({ valor: '5.4321', referenciaEm: '2026-12-03' }, ATOR);

    expect(casos.ativar.executar).toHaveBeenCalledWith({ codigo: 'SVN', ator: ATOR });
    expect(casos.desativar.executar).toHaveBeenCalledWith({ codigo: 'SVN', ator: ATOR });
    expect(casos.prioridade.executar).toHaveBeenCalledWith({
      codigo: 'SVN',
      prioridade: 5,
      ator: ATOR,
    });
    expect(casos.configurar.executar).toHaveBeenCalledWith({
      codigo: 'SVN',
      credencial: 'c',
      segredoWebhook: 's',
      ator: ATOR,
    });
    expect(casos.saldo.executar).toHaveBeenCalledWith({ codigo: 'SVN' });
    expect(casos.resumir.executar).toHaveBeenCalledWith({ inicio: DATA, fim: DATA });
    expect(casos.registrarCotacao.executar).toHaveBeenCalledWith({
      valor: '5.4321',
      informadaEm: '2026-12-03',
      ator: ATOR,
    });
    expect(await adaptador.cotacaoVigente()).toEqual({
      valor: '5.430000',
      referenciaEm: '2026-12-02',
      origem: 'AMBIENTE',
      desatualizada: true,
    });
  });

  it('tentativas do pedido em ordem e custo dos resumos em Dinheiro', async () => {
    const { casos, adaptador } = montar();
    const tentativas = await adaptador.tentativasDoPedido('pedido-1');
    expect(tentativas.map((t) => [t.ordem, t.codigoRecebido, t.codigoRecebidoEm])).toEqual([
      [1, false, null],
      [2, true, new Date('2026-12-01T10:02:00.000Z')],
    ]);
    expect(casos.tentativas.executar).toHaveBeenCalledWith({
      pedidoId: 'pedido-1',
      pagina: 1,
      tamanho: 100,
    });
    const resumos = await adaptador.resumirPorPedidos(['pedido-1']);
    expect(resumos.get('pedido-1')).toEqual({
      tentativas: 2,
      custo: reais(600),
      provedorFinal: null,
    });
  });
});

describe('PedidosPlataformaAdaptador (006)', () => {
  const dados = {
    id: 'pedido-1',
    organizacaoId: 'org-1',
    nivel: 'GOLD',
    status: 'CONCLUIDO',
    motivoCancelamento: null,
    preco: reais(1300),
    estorno: null,
    estornadoEm: null,
    numeroTelefone: null,
    tentativaAtualOrdem: 1,
    tentativasMaximas: 3,
    janelaExpiraEm: DATA,
    codigoRecebidoEm: DATA,
    criadoEm: DATA,
    finalizadoEm: DATA,
    atualizadoEm: DATA,
  };
  const resumo = {
    dados,
    criadoPor: { usuarioId: 'u1', nome: 'Cliente' },
    origem: 'APP',
    valorCapturado: reais(1300),
  };

  function montar(
    obter: ReturnType<typeof casoDeUso> = casoDeUso({ ...resumo, linhaDoTempo: [] }),
  ) {
    const casos = {
      listar: casoDeUso({ itens: [resumo], total: 1, pagina: 1, tamanho: 20 }),
      obter,
      consultarEstorno: casoDeUso({
        organizacaoId: 'org-1',
        capturado: reais(1300),
        estornado: reais(500),
        estornavel: reais(800),
      }),
      estornar: casoDeUso({
        dados: { ...dados, estorno: reais(800) },
        estornoCarteira: { lancamentoId: 'l1', saldoDisponivel: reais(9000) },
      }),
      resumir: casoDeUso({ total: 0, porStatus: {} }),
      contar: casoDeUso(3),
      precos: casoDeUso([{ nivel: 'GOLD', preco: reais(1000), atualizadoEm: DATA }]),
      definirPreco: casoDeUso({ nivel: 'GOLD', preco: null, atualizadoEm: DATA }),
    };
    const adaptador = new PedidosPlataformaAdaptador(
      como(casos.listar),
      como(casos.obter),
      como(casos.consultarEstorno),
      como(casos.estornar),
      como(casos.resumir),
      como(casos.contar),
      como(casos.precos),
      como(casos.definirPreco),
    );
    return { casos, adaptador };
  }

  it('lista e detalha com capturado, estornado zero e linha do tempo', async () => {
    const { adaptador } = montar();
    const pagina = await adaptador.listar({ pagina: 1, tamanho: 20 });
    expect(pagina.itens[0]).toMatchObject({
      capturado: reais(1300),
      estornado: Dinheiro.zero(),
      tentativaAtual: 1,
    });
    expect(await adaptador.obter('pedido-1')).toMatchObject({ id: 'pedido-1', linhaDoTempo: [] });
  });

  it('pedido inexistente vira null; outros erros sobem', async () => {
    expect(await montar(recusa('PEDIDO_NAO_ENCONTRADO')).adaptador.obter('x')).toBeNull();
    await expect(montar(recusa('OUTRO')).adaptador.obter('x')).rejects.toThrow('OUTRO');
  });

  it('situação do estorno, estorno com autor e rede, contagens e preços', async () => {
    const { casos, adaptador } = montar();
    expect(await adaptador.situacaoEstorno('pedido-1')).toEqual({
      organizacaoId: 'org-1',
      capturado: reais(1300),
      estornado: reais(500),
      estornavel: reais(800),
    });
    casos.consultarEstorno.executar.mockResolvedValueOnce(null);
    expect(await adaptador.situacaoEstorno('x')).toBeNull();

    const estorno = await adaptador.estornar({
      pedidoId: 'pedido-1',
      organizacaoId: 'org-1',
      valor: reais(300),
      motivo: 'm',
      ator: ATOR,
    });
    expect(estorno).toEqual({
      lancamentoId: 'l1',
      estornadoTotal: reais(800),
      saldoDisponivel: reais(9000),
    });
    expect(casos.estornar.executar).toHaveBeenCalledWith({
      pedidoId: 'pedido-1',
      organizacaoId: 'org-1',
      motivo: 'm',
      valorCentavos: 300,
      autorUsuarioId: 'sa',
      ip: '203.0.113.9',
      rastreio: 'r-1',
    });
    casos.estornar.executar.mockResolvedValueOnce({
      dados,
      estornoCarteira: { lancamentoId: 'l2', saldoDisponivel: reais(1) },
    });
    const semTotal = await adaptador.estornar({
      pedidoId: 'pedido-1',
      organizacaoId: 'org-1',
      valor: reais(300),
      motivo: 'm',
      ator: SEM_REDE,
    });
    expect(semTotal.estornadoTotal).toEqual(reais(300));
    expect(casos.estornar.executar).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ ip: expect.anything() }),
    );

    await adaptador.resumirPeriodo({ inicio: DATA, fim: DATA });
    expect(await adaptador.contarEmAndamento('org-1')).toBe(3);
    expect(casos.contar.executar).toHaveBeenCalledWith({ organizacaoId: 'org-1' });
    expect(await adaptador.precosNiveis()).toHaveLength(1);
    await adaptador.definirPrecoNivel('GOLD', null, SEM_REDE);
    await adaptador.definirPrecoNivel('GOLD', reais(1500), ATOR);
    expect(casos.definirPreco.executar.mock.calls).toEqual([
      [{ nivel: 'GOLD', precoCentavos: null, usuarioId: 'sa' }],
      [{ nivel: 'GOLD', precoCentavos: 1500, usuarioId: 'sa', ip: '203.0.113.9', rastreio: 'r-1' }],
    ]);
  });
});

describe('CarteiraPlataformaAdaptador (004)', () => {
  const lancamento = {
    paraProps: () => ({
      id: 'l1',
      organizacaoId: 'org-1',
      tipo: 'AJUSTE',
      valor: reais(5000),
      efeitoDisponivel: reais(5000),
      efeitoReservado: Dinheiro.zero(),
      saldoDisponivelApos: reais(5000),
      saldoReservadoApos: Dinheiro.zero(),
      referencia: { tipo: 'AJUSTE', id: 'a1' },
      descricao: 'Ajuste',
      motivo: 'm',
      autor: { tipo: 'USUARIO', id: 'sa' },
      criadoEm: DATA,
    }),
  };

  function montar(ajuste: unknown) {
    const casos = {
      saldo: casoDeUso({ saldoDisponivel: reais(10), saldoReservado: reais(2) }),
      ajustar: casoDeUso(ajuste),
      lancamentos: casoDeUso({ itens: [lancamento], total: 1, pagina: 1, tamanho: 20 }),
      daReferencia: casoDeUso([lancamento]),
      resumir: casoDeUso({}),
    };
    const adaptador = new CarteiraPlataformaAdaptador(
      como(casos.saldo),
      como(casos.ajustar),
      como(casos.lancamentos),
      como(casos.daReferencia),
      como(casos.resumir),
    );
    return { casos, adaptador };
  }

  it('saldo, ajuste com autor USUARIO e lançamentos sem a organização', async () => {
    const { casos, adaptador } = montar({
      lancamentoIds: ['l1'],
      saldoDisponivel: reais(5000),
      saldoReservado: Dinheiro.zero(),
    });
    expect(await adaptador.saldo('org-1')).toEqual({ disponivel: reais(10), reservado: reais(2) });
    expect(
      await adaptador.ajustar({
        organizacaoId: 'org-1',
        valor: reais(5000),
        motivo: 'm',
        ator: ATOR,
      }),
    ).toEqual({
      lancamentoId: 'l1',
      saldoDisponivel: reais(5000),
      saldoReservado: Dinheiro.zero(),
    });
    expect(casos.ajustar.executar).toHaveBeenCalledWith({
      organizacaoId: 'org-1',
      valor: reais(5000),
      motivo: 'm',
      autor: { tipo: 'USUARIO', id: 'sa' },
      ip: '203.0.113.9',
      rastreio: 'r-1',
    });
    await adaptador.ajustar({
      organizacaoId: 'org-1',
      valor: reais(1),
      motivo: 'm',
      ator: SEM_REDE,
    });
    expect(casos.ajustar.executar).toHaveBeenLastCalledWith({
      organizacaoId: 'org-1',
      valor: reais(1),
      motivo: 'm',
      autor: { tipo: 'USUARIO', id: 'sa' },
    });

    const pagina = await adaptador.lancamentos({ organizacaoId: 'org-1', pagina: 1, tamanho: 20 });
    expect(pagina.itens[0]).not.toHaveProperty('organizacaoId');
    expect(pagina.itens[0]?.tipo).toBe('AJUSTE');
    expect(await adaptador.lancamentosDoPedido('org-1', 'pedido-1')).toHaveLength(1);
    expect(casos.daReferencia.executar).toHaveBeenCalledWith({
      organizacaoId: 'org-1',
      referencia: { tipo: 'PEDIDO', id: 'pedido-1' },
    });
    await adaptador.resumirPeriodo({ inicio: DATA, fim: DATA });
    expect(casos.resumir.executar).toHaveBeenCalledWith({ inicio: DATA, fim: DATA });
  });

  it('carteira sem o lançamento do ajuste é erro de programação', async () => {
    const { adaptador } = montar({
      lancamentoIds: [],
      saldoDisponivel: reais(1),
      saldoReservado: reais(0),
    });
    await expect(
      adaptador.ajustar({ organizacaoId: 'org-1', valor: reais(1), motivo: 'm', ator: ATOR }),
    ).rejects.toThrow('A carteira não devolveu o lançamento do ajuste.');
  });
});

describe('RecargasPlataformaAdaptador (004)', () => {
  it('lista sem os dados do Pix e resume em Dinheiro', async () => {
    const recarga = {
      paraProps: () => ({
        id: 'r1',
        organizacaoId: 'org-1',
        usuarioId: 'u1',
        valor: reais(10_000),
        status: 'CONFIRMADA',
        adaptador: 'MERCADO_PAGO',
        copiaECola: 'pix-copia-e-cola',
        qrCodeBase64: 'qr',
        linkPagamento: 'https://pagamento',
        expiraEm: null,
        confirmadaEm: DATA,
        valorPago: reais(10_000),
        criadoEm: DATA,
      }),
    };
    const listar = casoDeUso({ itens: [recarga], total: 1, pagina: 1, tamanho: 20 });
    const resumir = casoDeUso({ quantidade: 2, valorCentavos: 15_000n });
    const adaptador = new RecargasPlataformaAdaptador(como(listar), como(resumir));

    const pagina = await adaptador.listar({ pagina: 1, tamanho: 20 });
    for (const campo of ['copiaECola', 'qrCodeBase64', 'linkPagamento']) {
      expect(pagina.itens[0]).not.toHaveProperty(campo);
    }
    expect(listar.executar).toHaveBeenLastCalledWith({
      organizacaoId: null,
      pagina: 1,
      tamanho: 20,
    });
    await adaptador.listar({
      organizacaoId: 'org-1',
      status: 'CONFIRMADA',
      inicio: DATA,
      fim: DATA,
      pagina: 2,
      tamanho: 10,
    });
    expect(listar.executar).toHaveBeenLastCalledWith({
      organizacaoId: 'org-1',
      status: 'CONFIRMADA',
      inicio: DATA,
      fim: DATA,
      pagina: 2,
      tamanho: 10,
    });
    expect(await adaptador.resumirPeriodo({ inicio: DATA, fim: DATA })).toEqual({
      quantidade: 2,
      valor: reais(15_000),
    });
  });
});

describe('LandingsPlataformaAdaptador (008)', () => {
  const visao = {
    dados: {
      id: 'lp1',
      organizacaoId: 'org-1',
      nome: 'Loja',
      slug: 'loja',
      dados: { titulo: 'Loja' },
      publicadaPrimeiraVezEm: DATA,
      venceEm: DATA,
      retiradaEm: null,
      retiradaMotivo: null,
      criadoPorUsuarioId: 'u1',
      criadoEm: DATA,
      atualizadoEm: DATA,
    },
    status: 'PUBLICADA',
    url: 'https://loja.lp.cronn.dev',
  };

  function montar(
    sobrescrever: {
      obter?: ReturnType<typeof casoDeUso>;
      retirar?: ReturnType<typeof casoDeUso>;
      definir?: ReturnType<typeof casoDeUso>;
    } = {},
  ) {
    const casos = {
      listar: casoDeUso({ itens: [visao], total: 1, pagina: 1, tamanho: 20 }),
      obter:
        sobrescrever.obter ??
        casoDeUso({
          landing: visao,
          publicacoes: [
            {
              id: 'pub1',
              tipo: 'PUBLICACAO',
              prazoHoras: 72,
              preco: reais(1500),
              venceEmAntes: null,
              venceEmDepois: DATA,
              criadoPorUsuarioId: 'u1',
              criadoEm: DATA,
              organizacaoId: 'org-1',
            },
          ],
        }),
      retirar: sobrescrever.retirar ?? casoDeUso(visao),
      contar: casoDeUso(4),
      precos: casoDeUso([{ prazoHoras: 24, preco: reais(1500), atualizadoEm: DATA }]),
      definir:
        sobrescrever.definir ??
        casoDeUso({ prazoHoras: 24, preco: reais(2000), atualizadoEm: DATA }),
    };
    const adaptador = new LandingsPlataformaAdaptador(
      como(casos.listar),
      como(casos.obter),
      como(casos.retirar),
      como(casos.contar),
      como(casos.precos),
      como(casos.definir),
    );
    return { casos, adaptador };
  }

  it('lista, detalha, conta e lê preços', async () => {
    const { adaptador } = montar();
    expect((await adaptador.listar({ pagina: 1, tamanho: 20 })).itens[0]).toMatchObject({
      status: 'PUBLICADA',
      conteudo: { titulo: 'Loja' },
    });
    const detalhe = await adaptador.obter('lp1');
    expect(detalhe?.publicacoes[0]).not.toHaveProperty('organizacaoId');
    expect(await adaptador.contarDaOrganizacao('org-1')).toBe(4);
    expect(await adaptador.precos()).toHaveLength(1);
  });

  it('inexistente vira null/false; retirada leva autor e rede', async () => {
    const naoEncontrada = recusa('LANDING_NAO_ENCONTRADA');
    const { adaptador } = montar({ obter: naoEncontrada, retirar: naoEncontrada });
    expect(await adaptador.obter('x')).toBeNull();
    expect(await adaptador.retirar({ landingId: 'x', motivo: 'm', ator: ATOR })).toBe(false);

    const { casos, adaptador: outro } = montar();
    expect(await outro.retirar({ landingId: 'lp1', motivo: 'm', ator: SEM_REDE })).toBe(true);
    expect(casos.retirar.executar).toHaveBeenCalledWith({
      landingId: 'lp1',
      motivo: 'm',
      usuarioId: 'sa',
    });
    await outro.retirar({ landingId: 'lp1', motivo: 'm', ator: ATOR });
    expect(casos.retirar.executar).toHaveBeenLastCalledWith({
      landingId: 'lp1',
      motivo: 'm',
      usuarioId: 'sa',
      ip: '203.0.113.9',
      rastreio: 'r-1',
    });
  });

  it('define preço; sem retorno do dono é erro de programação', async () => {
    const { casos, adaptador } = montar();
    expect(await adaptador.definirPreco(24, reais(2000), ATOR)).toMatchObject({ prazoHoras: 24 });
    await adaptador.definirPreco(24, reais(2000), SEM_REDE);
    expect(casos.definir.executar.mock.calls).toEqual([
      [
        {
          prazoHoras: 24,
          precoCentavos: 2000,
          usuarioId: 'sa',
          ip: '203.0.113.9',
          rastreio: 'r-1',
        },
      ],
      [{ prazoHoras: 24, precoCentavos: 2000, usuarioId: 'sa' }],
    ]);
    const { adaptador: semRetorno } = montar({ definir: casoDeUso(null) });
    await expect(semRetorno.definirPreco(24, reais(2000), ATOR)).rejects.toThrow(
      'A 008 não devolveu o preço gravado.',
    );
  });
});

describe('OrganizacoesPlataformaAdaptador (002/003)', () => {
  const props = {
    id: 'org-1',
    nome: 'Loja',
    documentoTipo: 'CNPJ',
    documentoNumero: '12345678000195',
    emailContato: 'a@b.com',
    telefone: null,
    status: 'ATIVA',
    bloqueadaEm: null,
    bloqueioMotivo: null,
    criadoEm: DATA,
    atualizadoEm: DATA,
  };

  function montar(
    bloquear = casoDeUso({}),
    obter = casoDeUso({
      organizacao: props,
      membros: [
        {
          usuarioId: 'u1',
          nome: 'Cliente',
          email: 'c@b.com',
          perfil: 'ADMIN',
          status: 'ATIVO',
          ultimoAcessoEm: null,
          criadoEm: DATA,
          senha: 'nunca',
        },
      ],
      totalMembros: 1,
    }),
  ) {
    const casos = {
      listar: casoDeUso({ itens: [props], total: 1, pagina: 1, tamanho: 20 }),
      obter,
      nomes: casoDeUso(new Map([['org-1', 'Loja']])),
      bloquear,
      desbloquear: casoDeUso({}),
      doUsuario: casoDeUso([
        { organizacaoId: 'org-1', nome: 'Loja', perfil: 'ADMIN', status: 'ATIVA' },
      ]),
    };
    const adaptador = new OrganizacoesPlataformaAdaptador(
      como(casos.listar),
      como(casos.obter),
      como(casos.nomes),
      como(casos.bloquear),
      como(casos.desbloquear),
      como(casos.doUsuario),
    );
    return { casos, adaptador };
  }

  it('lista, detalha só os campos do contrato, nomes, existência e vínculos', async () => {
    const { adaptador } = montar();
    expect((await adaptador.listar({ pagina: 1, tamanho: 20 })).itens[0]?.id).toBe('org-1');
    const detalhe = await adaptador.obter('org-1');
    expect(detalhe?.membros[0]).not.toHaveProperty('senha');
    expect(await adaptador.existe('org-1')).toBe(true);
    expect(await adaptador.existe('org-2')).toBe(false);
    expect((await adaptador.nomes(['org-1'])).get('org-1')).toBe('Loja');
    expect(await adaptador.organizacoesDoUsuario('u1')).toHaveLength(1);
  });

  it('bloqueio com autor e rede; inexistente vira false/null', async () => {
    const { casos, adaptador } = montar();
    expect(await adaptador.bloquear({ organizacaoId: 'org-1', motivo: 'm', ator: ATOR })).toBe(
      true,
    );
    expect(casos.bloquear.executar).toHaveBeenCalledWith({
      organizacaoId: 'org-1',
      motivo: 'm',
      autorUsuarioId: 'sa',
      ip: '203.0.113.9',
      rastreio: 'r-1',
    });
    expect(
      await adaptador.desbloquear({ organizacaoId: 'org-1', motivo: 'm', ator: SEM_REDE }),
    ).toBe(true);
    expect(casos.desbloquear.executar).toHaveBeenCalledWith({
      organizacaoId: 'org-1',
      motivo: 'm',
      autorUsuarioId: 'sa',
    });

    const naoEncontrada = recusa('ORGANIZACAO_NAO_ENCONTRADA');
    const { adaptador: vazio } = montar(naoEncontrada, naoEncontrada);
    expect(await vazio.obter('x')).toBeNull();
    expect(await vazio.bloquear({ organizacaoId: 'x', motivo: 'm', ator: ATOR })).toBe(false);
  });
});

describe('UsuariosPlataformaAdaptador (002)', () => {
  const usuario = {
    id: 'u1',
    nome: 'Cliente',
    email: 'c@b.com',
    documento: { tipo: 'CPF', numero: '52998224725', formatar: () => 'x' },
    emailConfirmado: true,
    doisFatoresAtivo: false,
    status: 'ATIVO',
    perfilPlataforma: null,
    ultimoLoginEm: null,
    bloqueadoEm: null,
    bloqueioMotivo: null,
    criadoEm: DATA,
  };

  function montar(obter = casoDeUso(usuario), bloquear = casoDeUso(undefined)) {
    const casos = {
      listar: casoDeUso({
        itens: [usuario, { ...usuario, documento: null }],
        total: 2,
        pagina: 1,
        tamanho: 20,
      }),
      obter,
      bloquear,
      desbloquear: casoDeUso(undefined),
    };
    const adaptador = new UsuariosPlataformaAdaptador(
      como(casos.listar),
      como(casos.obter),
      como(casos.bloquear),
      como(casos.desbloquear),
    );
    return { casos, adaptador };
  }

  it('documento vira tipo e número; inexistente vira null/false', async () => {
    const { adaptador } = montar();
    const pagina = await adaptador.listar({ pagina: 1, tamanho: 20 });
    expect(pagina.itens.map((u) => u.documento)).toEqual([
      { tipo: 'CPF', numero: '52998224725' },
      null,
    ]);
    expect((await adaptador.obter('u1'))?.id).toBe('u1');

    const naoEncontrado = recusa('IDENTIDADE_USUARIO_NAO_ENCONTRADO');
    const { adaptador: vazio } = montar(naoEncontrado, naoEncontrado);
    expect(await vazio.obter('x')).toBeNull();
    expect(await vazio.bloquear({ usuarioId: 'x', motivo: 'm', ator: ATOR })).toBe(false);
  });

  it('bloqueio e desbloqueio com autor e rede; protegido sobe', async () => {
    const { casos, adaptador } = montar();
    expect(await adaptador.bloquear({ usuarioId: 'u1', motivo: 'm', ator: ATOR })).toBe(true);
    expect(casos.bloquear.executar).toHaveBeenCalledWith({
      usuarioId: 'u1',
      motivo: 'm',
      autorUsuarioId: 'sa',
      ip: '203.0.113.9',
      rastreio: 'r-1',
    });
    expect(await adaptador.desbloquear({ usuarioId: 'u1', motivo: 'm', ator: SEM_REDE })).toBe(
      true,
    );
    expect(casos.desbloquear.executar).toHaveBeenCalledWith({
      usuarioId: 'u1',
      motivo: 'm',
      autorUsuarioId: 'sa',
    });
    const { adaptador: protegido } = montar(
      casoDeUso(usuario),
      recusa('PLATAFORMA_USUARIO_PROTEGIDO'),
    );
    await expect(protegido.bloquear({ usuarioId: 'u1', motivo: 'm', ator: ATOR })).rejects.toThrow(
      'PLATAFORMA_USUARIO_PROTEGIDO',
    );
  });
});

describe('IntegracoesPlataformaAdaptador (007/009)', () => {
  const ativacao = {
    id: 'a1',
    etapa: 'REGISTRADO',
    status: 'CONCLUIDA',
    nomeExibicao: 'Loja',
    numeroTelefone: null,
    erro: null,
    criadoEm: DATA,
    atualizadoEm: DATA,
    wabaId: 'nao-sai',
  };

  function montar(bms: ReturnType<typeof casoDeUso>, ativacoes: ReturnType<typeof casoDeUso>) {
    const chaves = casoDeUso([
      { situacao: 'ATIVA' },
      { situacao: 'REVOGADA' },
      { situacao: 'ATIVA' },
    ]);
    return {
      ativacoes,
      adaptador: new IntegracoesPlataformaAdaptador(como(bms), como(ativacoes), como(chaves)),
    };
  }

  it('conta BMs e chaves ativas e devolve a ativação do pedido', async () => {
    const { ativacoes, adaptador } = montar(
      casoDeUso([{}, {}]),
      casoDeUso({ itens: [ativacao], total: 1, pagina: 1, tamanho: 1 }),
    );
    expect(await adaptador.contarBms('org-1')).toBe(2);
    expect(await adaptador.contarChavesAtivas('org-1')).toBe(2);
    const encontrada = await adaptador.ativacaoDoPedido('org-1', 'pedido-1');
    expect(encontrada).toMatchObject({ id: 'a1', status: 'CONCLUIDA' });
    expect(encontrada).not.toHaveProperty('wabaId');
    expect(ativacoes.executar).toHaveBeenCalledWith({
      organizacaoId: 'org-1',
      pedidoId: 'pedido-1',
      pagina: 1,
      tamanho: 1,
    });
  });

  it('Meta desativada vira null; pedido sem ativação também', async () => {
    const desativada = recusa('META_INTEGRACAO_DESATIVADA');
    const { adaptador } = montar(desativada, desativada);
    expect(await adaptador.contarBms('org-1')).toBeNull();
    expect(await adaptador.ativacaoDoPedido('org-1', 'pedido-1')).toBeNull();
    const { adaptador: semAtivacao } = montar(
      casoDeUso([]),
      casoDeUso({ itens: [], total: 0, pagina: 1, tamanho: 1 }),
    );
    expect(await semAtivacao.ativacaoDoPedido('org-1', 'pedido-1')).toBeNull();
  });
});

describe('AuditoriaPlataformaAdaptador (001)', () => {
  it('repassa o filtro ao dono', async () => {
    const listar = casoDeUso({ itens: [], total: 0, pagina: 1, tamanho: 20 });
    const adaptador = new AuditoriaPlataformaAdaptador(como(listar));
    expect(await adaptador.listar({ acao: 'x', pagina: 1, tamanho: 20 })).toEqual({
      itens: [],
      total: 0,
      pagina: 1,
      tamanho: 20,
    });
    expect(listar.executar).toHaveBeenCalledWith({ acao: 'x', pagina: 1, tamanho: 20 });
  });
});
