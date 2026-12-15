import { beforeEach, describe, expect, it } from '@jest/globals';
import { AmbienteProvedores } from '../../../../../test/falsos/provedores.ambiente';
import { AGORA, oferta, provedor, tentativa } from '../../../../../test/falsos/provedores.falsos';

const CANCELADA_PELO_CLIENTE = {
  codigoRecebidoEm: null,
  status: 'CANCELADA',
  motivoEncerramento: 'CLIENTE',
} as const;

describe('consultas do módulo provedores (contratos da 006 e da 010)', () => {
  let amb: AmbienteProvedores;

  beforeEach(async () => {
    amb = new AmbienteProvedores();
    await amb.provedores.salvar(provedor('SMS24H'));
    amb.registro.adaptador('SMS24H');
    await amb.tentativas.inserir(
      tentativa({ ordem: 2, codigo: '123', status: 'CODIGO_RECEBIDO', codigoRecebidoEm: AGORA }),
    );
    await amb.tentativas.inserir(
      tentativa({ id: 'tent-0', ordem: 1, provedorId: 'apagado', status: 'FALHOU' }),
    );
  });

  it('ConsultarTentativa devolve a visão sem dados do fornecedor', async () => {
    const visao = await amb.consultarTentativa.executar({ tentativaId: 'tent-1' });
    expect(visao).toEqual({
      id: 'tent-1',
      pedidoId: 'pedido-1',
      ordem: 2,
      status: 'CODIGO_RECEBIDO',
      numeroTelefone: '+5511999990000',
      codigo: '123',
      codigoRecebidoEm: AGORA,
      cancelavelApos: new Date(AGORA.getTime() + 120_000),
      prazoMaximoProvedorEm: new Date(AGORA.getTime() + 1_200_000),
      suportaNovoSms: true,
      novoSmsSolicitadoEm: null,
    });
    expect((await amb.consultarTentativa.executar({ tentativaId: 'tent-0' })).suportaNovoSms).toBe(
      false,
    );
    await expect(amb.consultarTentativa.executar({ tentativaId: 'x' })).rejects.toMatchObject({
      codigo: 'PROVEDORES_TENTATIVA_NAO_ENCONTRADA',
    });
  });

  it('ListarTentativasDoPedido em ordem', async () => {
    const lista = await amb.listarDoPedido.executar({ pedidoId: 'pedido-1' });
    expect(lista.map((item) => [item.id, item.suportaNovoSms])).toEqual([
      ['tent-0', false],
      ['tent-1', true],
    ]);
  });

  it('ConsultarCustosPorPedidos soma por pedido e completa com zero', async () => {
    await amb.tentativas.inserir(
      tentativa({ id: 'tent-3', codigoRecebidoEm: AGORA, custoAdicionalBrlCentavos: 30n }),
    );
    expect(await amb.custos.executar({ pedidoIds: ['pedido-1', 'pedido-2', 'pedido-1'] })).toEqual({
      'pedido-1': 630n,
      'pedido-2': 0n,
    });
    expect(await amb.custos.executar({ pedidoIds: [] })).toEqual({});
    // Cancelada pelo cliente, sem código: o fornecedor devolveu o valor.
    await amb.tentativas.inserir(
      tentativa({ id: 'tent-4', pedidoId: 'pedido-2', ...CANCELADA_PELO_CLIENTE }),
    );
    expect(await amb.custos.executar({ pedidoIds: ['pedido-2'] })).toEqual({ 'pedido-2': 0n });
    await expect(
      amb.custos.executar({ pedidoIds: Array.from({ length: 101 }, (_, i) => String(i)) }),
    ).rejects.toMatchObject({ codigo: 'VALIDACAO_ENTRADA_INVALIDA' });
  });

  it('ListarTentativas valida filtros e nunca devolve o código do SMS', async () => {
    amb.tentativas.codigosPorProvedor.set('prov-sms24h', 'SMS24H');
    await amb.tentativas.salvar(tentativa({ cotacaoMicro: 5_430_000n, codigo: 'CODIGO-SECRETO' }));
    const de = new Date('2026-12-01T00:00:00.000Z');
    const pagina = await amb.listarTentativas.executar({
      pagina: 1,
      tamanho: 10,
      provedor: 'SMS24H',
      status: 'AGUARDANDO_CODIGO',
      de,
      ate: AGORA,
      organizacaoId: 'org-1',
      pedidoId: 'pedido-1',
    });
    expect(amb.tentativas.ultimoFiltro).toEqual({
      pagina: 1,
      tamanho: 10,
      provedor: 'SMS24H',
      status: 'AGUARDANDO_CODIGO',
      de,
      ate: AGORA,
      organizacaoId: 'org-1',
      pedidoId: 'pedido-1',
    });
    expect(pagina.total).toBe(2);
    const item = pagina.itens.find((linha) => linha.id === 'tent-1');
    expect(item).toMatchObject({
      provedor: 'SMS24H',
      custoCentavos: 300,
      custoBrlCentavos: 300,
      cotacao: '5.430000',
      codigoRecebido: false,
      criadoEm: AGORA.toISOString(),
    });
    expect(JSON.stringify(pagina)).not.toContain('CODIGO-SECRETO');
    const semNumero = pagina.itens.find((linha) => linha.id === 'tent-0');
    expect(semNumero).toMatchObject({ cotacao: null, finalizadaEm: null });

    await amb.listarTentativas.executar({ pagina: 2, tamanho: 100 });
    expect(amb.tentativas.ultimoFiltro).toEqual({ pagina: 2, tamanho: 100 });
  });

  it('ListarTentativas recusa filtros inválidos com todos os campos', async () => {
    await expect(
      amb.listarTentativas.executar({
        pagina: 0,
        tamanho: 101,
        provedor: 'X',
        status: 'Y',
        de: AGORA,
        ate: new Date(0),
      }),
    ).rejects.toMatchObject({
      erros: [
        expect.objectContaining({ campo: 'pagina' }),
        expect.objectContaining({ campo: 'tamanho' }),
        expect.objectContaining({ campo: 'provedor' }),
        expect.objectContaining({ campo: 'status' }),
        expect.objectContaining({ campo: 'de' }),
      ],
    });
  });

  it('ListarProvedores mostra os cinco do catálogo com saúde, oferta e taxa', async () => {
    await amb.provedores.salvar(
      provedor('SVN', {
        retiradoAte: new Date(AGORA.getTime() + 60_000),
        motivoRetirada: 'FALHAS',
        segredoWebhookCifrado: 'x',
        tokenWebhookHash: 'y',
        saldo: { centavos: 100n, moeda: 'USD', brlCentavos: 543n, lidoEm: AGORA },
      }),
    );
    await amb.provedores.salvar(
      provedor('CHIPSMS', { retiradoAte: new Date(AGORA.getTime() - 1) }),
    );
    amb.cache.ofertas.set(
      'SVN',
      oferta({
        moeda: 'USD',
        custoCentavos: 100n,
        custoBrlCentavos: 543n,
        cotacaoMicro: 5_430_000n,
        custoPremiumBrlCentavos: 700n,
      }),
    );
    amb.cache.ofertas.set('SMS24H', oferta());
    amb.cache.taxas.set('SVN', { percentual: 88, amostra: 40, origem: 'MEDIDA' });
    amb.tentativas.estatisticas.set('prov-sms24h', {
      tentativas: 25,
      comCodigo: 20,
      semCodigo: 5,
      custoSemCodigoBrlCentavos: 1500n,
    });

    const lista = await amb.listarProvedores.executar();
    expect(lista.map((item) => item.codigo)).toEqual([
      'SMS24H',
      'SVN',
      'CHIPSMS',
      'ONLINESIM',
      'SIMULADO',
    ]);
    const [sms24h, svn, chipsms, onlinesim] = lista;
    expect(svn).toMatchObject({
      configurado: true,
      ativo: true,
      credencialConfigurada: true,
      segredoWebhookConfigurado: true,
      tokenWebhookGerado: true,
      retiradoAte: new Date(AGORA.getTime() + 60_000).toISOString(),
      motivoRetirada: 'FALHAS',
      saldo: {
        valorCentavos: 100,
        moeda: 'USD',
        valorBrlCentavos: 543,
        lidoEm: AGORA.toISOString(),
      },
      oferta: { custoCentavos: 100, cotacao: '5.430000', custoPremiumBrlCentavos: 700 },
      taxaEntrega: { percentual: 88, origem: 'MEDIDA' },
    });
    expect(sms24h).toMatchObject({
      oferta: { cotacao: null, custoPremiumBrlCentavos: null },
      taxaEntrega: { percentual: 80, amostra: 25, origem: 'MEDIDA' },
      ultimos7Dias: { tentativas: 25, comCodigo: 20, custoSemCodigoBrlCentavos: 1500 },
      saldo: null,
    });
    expect(chipsms).toMatchObject({ retiradoAte: null, motivoRetirada: null, oferta: null });
    expect(svn?.id).toBe('prov-svn');
    expect(onlinesim).toMatchObject({
      id: null,
      configurado: false,
      ativo: false,
      prioridade: 40,
      nome: 'OnlineSim',
      credencialConfigurada: false,
      configuracao: { protocolo: 'ONLINESIM' },
      taxaEntrega: { percentual: 70, origem: 'PADRAO' },
      ultimos7Dias: { tentativas: 0, comCodigo: 0, custoSemCodigoBrlCentavos: 0 },
    });
  });

  describe('plataforma (spec 010)', () => {
    it('SolicitarAtualizacaoSaldo enfileira só para provedor com credencial', async () => {
      expect(await amb.solicitarSaldo.executar({ codigo: 'SMS24H' })).toEqual({
        codigo: 'SMS24H',
        solicitadoEm: AGORA,
      });
      expect(amb.agendadorSaldo.solicitados).toEqual(['SMS24H']);
      await expect(amb.solicitarSaldo.executar({ codigo: 'ONLINESIM' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_CREDENCIAL_AUSENTE',
      });
      await amb.provedores.salvar(provedor('SVN', { credencialCifrada: null }));
      await expect(amb.solicitarSaldo.executar({ codigo: 'SVN' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_CREDENCIAL_AUSENTE',
      });
      await expect(amb.solicitarSaldo.executar({ codigo: 'NAO_EXISTE' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_PROVEDOR_NAO_ENCONTRADO',
      });
      expect(amb.agendadorSaldo.solicitados).toHaveLength(1);
    });

    it('ResumirProvedoresPeriodo calcula taxa em bps, tempo médio e custo', async () => {
      await amb.provedores.salvar(provedor('SVN'));
      await amb.tentativas.inserir(
        tentativa({
          id: 'tent-2',
          codigoRecebidoEm: new Date(AGORA.getTime() + 30_000),
          custoAdicionalBrlCentavos: 50n,
        }),
      );
      await amb.tentativas.inserir(
        tentativa({ id: 'tent-fora', criadoEm: new Date(AGORA.getTime() + 3_600_000) }),
      );
      const resumo = await amb.resumirProvedores.executar({
        inicio: new Date(AGORA.getTime() - 1000),
        fim: new Date(AGORA.getTime() + 1000),
      });
      expect(resumo.map((item) => item.codigo)).toEqual(['SMS24H', 'SVN']);
      const [sms24h, svn] = resumo;
      expect(sms24h).toMatchObject({
        id: 'prov-sms24h',
        tentativas: 2,
        sucessos: 2,
        taxaEntregaBps: 10_000,
      });
      expect(sms24h?.custo.centavos).toBe(650n);
      expect(svn).toMatchObject({
        tentativas: 0,
        sucessos: 0,
        taxaEntregaBps: 0,
        tempoMedioAteCodigoSegundos: null,
      });
      expect(svn?.custo.centavos).toBe(0n);
    });

    it('ResumirProvedoresPeriodo arredonda a taxa e o tempo para baixo', async () => {
      amb.tentativas.linhas.clear();
      const base = {
        codigoRecebidoEm: null,
        status: 'CANCELADA',
        motivoEncerramento: 'EXPIRACAO',
      } as const;
      await amb.tentativas.inserir(tentativa({ id: 'a', ...base }));
      await amb.tentativas.inserir(tentativa({ id: 'b', ...base }));
      await amb.tentativas.inserir(
        tentativa({ id: 'c', codigoRecebidoEm: new Date(AGORA.getTime() + 45_500) }),
      );
      const [sms24h] = await amb.resumirProvedores.executar({
        inicio: AGORA,
        fim: new Date(AGORA.getTime() + 1),
      });
      expect(sms24h).toMatchObject({
        tentativas: 3,
        sucessos: 1,
        taxaEntregaBps: 3333,
        tempoMedioAteCodigoSegundos: 45,
      });
    });

    it('ResumirProvedoresPeriodo ignora a cancelada pelo cliente e a em andamento', async () => {
      amb.tentativas.linhas.clear();
      await amb.tentativas.inserir(tentativa({ id: 'a', ...CANCELADA_PELO_CLIENTE }));
      await amb.tentativas.inserir(
        tentativa({ id: 'b', codigoRecebidoEm: null, status: 'AGUARDANDO_CODIGO' }),
      );
      const [sms24h] = await amb.resumirProvedores.executar({
        inicio: AGORA,
        fim: new Date(AGORA.getTime() + 1),
      });
      expect(sms24h).toMatchObject({ tentativas: 0, sucessos: 0, taxaEntregaBps: 0 });
      expect(sms24h?.custo.centavos).toBe(0n);
    });

    it('ResumirTentativasPorPedidos traz quantidade, custo e o provedor da última', async () => {
      await amb.tentativas.inserir(
        tentativa({ id: 'tent-sem-codigo', ordem: 3, ...CANCELADA_PELO_CLIENTE }),
      );
      const resumo = await amb.resumirPorPedidos.executar({
        pedidoIds: ['pedido-1', 'pedido-2', 'pedido-1'],
      });
      expect(resumo.get('pedido-1')).toEqual({
        tentativas: 3,
        custoBrlCentavos: 300n,
        provedorFinal: { id: 'prov-sms24h', codigo: 'SMS24H', nome: 'sms24h' },
      });
      expect(resumo.get('pedido-2')).toEqual({
        tentativas: 0,
        custoBrlCentavos: 0n,
        provedorFinal: null,
      });
      expect((await amb.resumirPorPedidos.executar({ pedidoIds: [] })).size).toBe(0);
      await expect(
        amb.resumirPorPedidos.executar({
          pedidoIds: Array.from({ length: 101 }, (_, i) => String(i)),
        }),
      ).rejects.toMatchObject({ codigo: 'VALIDACAO_ENTRADA_INVALIDA' });
    });
  });
});
