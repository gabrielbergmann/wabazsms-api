import { beforeEach, describe, expect, it } from '@jest/globals';
import { AmbienteProvedores } from '../../../../../test/falsos/provedores.ambiente';
import { AGORA, oferta, provedor, tentativa } from '../../../../../test/falsos/provedores.falsos';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroProvedor } from '../../dominio/erro-provedor';
import type { SolicitarNumeroEntrada } from './solicitar-numero.caso-de-uso';

const erro = (categoria: ErroProvedor['categoria'], tempoEsgotado = false): ErroProvedor =>
  new ErroProvedor({ provedor: 'SMS24H', operacao: 'compra', categoria, tempoEsgotado });

describe('SolicitarNumeroCasoDeUso e leitura de candidatos', () => {
  let amb: AmbienteProvedores;
  const entrada = (mudancas: Partial<SolicitarNumeroEntrada> = {}): SolicitarNumeroEntrada => ({
    pedidoId: 'pedido-9',
    organizacaoId: 'org-1',
    nivel: 'BRONZE',
    ordemTentativa: 1,
    precoVendaCentavos: 1000n,
    prazoOrcamentoEm: new Date(AGORA.getTime() + 10_000),
    ...mudancas,
  });

  beforeEach(async () => {
    amb = new AmbienteProvedores();
    await amb.provedores.salvar(provedor('SMS24H'));
    await amb.provedores.salvar(provedor('SVN'));
    amb.cache.ofertas.set('SMS24H', oferta({ custoBrlCentavos: 400n }));
    amb.cache.ofertas.set(
      'SVN',
      oferta({
        moeda: 'USD',
        custoCentavos: 50n,
        custoBrlCentavos: 272n,
        cotacaoMicro: 5_432_100n,
      }),
    );
  });

  it('compra no mais barato, grava a tentativa e agenda a primeira consulta', async () => {
    const numero = await amb.solicitar.executar(entrada());
    expect(numero).toMatchObject({
      numeroTelefone: '+5511999990000',
      operadora: 'vivo',
      suportaNovoSms: true,
      ordem: 1,
      cancelavelApos: new Date(AGORA.getTime() + 120_000),
      prazoMaximoProvedorEm: new Date(AGORA.getTime() + 1_200_000),
    });
    expect(numero).not.toHaveProperty('provedor');
    const salva = amb.tentativas.obter(numero.tentativaId);
    expect(salva.dados).toMatchObject({
      status: 'AGUARDANDO_CODIGO',
      provedorId: 'prov-svn',
      custoCentavos: 50n,
      custoMoeda: 'USD',
      custoBrlCentavos: 272n,
      cotacaoMicro: 5_432_100n,
    });
    expect(amb.registro.adaptador('SVN').compras[0]).toEqual({
      idTentativa: numero.tentativaId,
      premium: false,
      custoMaximo: Dinheiro.deCentavos(184n, 'USD'),
    });
    expect(amb.agendador.chamadas).toEqual([
      { tipo: 'consulta', tentativaId: numero.tentativaId, atrasoMs: 5000, sequencia: 1 },
    ]);
  });

  it('usa o custo informado na compra e o preço em real como teto', async () => {
    amb.cache.ofertas.delete('SVN');
    amb.registro.adaptador('SMS24H').compra = {
      referenciaExterna: 'r',
      numeroTelefone: '+5511988887777',
      operadora: null,
      custo: Dinheiro.deCentavos(390n),
    };
    const numero = await amb.solicitar.executar(entrada());
    expect(amb.tentativas.obter(numero.tentativaId).dados).toMatchObject({
      custoCentavos: 390n,
      custoBrlCentavos: 390n,
      cotacaoMicro: null,
    });
    expect(amb.registro.adaptador('SMS24H').compras[0]?.custoMaximo).toEqual(
      Dinheiro.deCentavos(1000n),
    );
  });

  it('Gold compra premium quando cabe e grava o custo premium', async () => {
    await amb.provedores.salvar(provedor('CHIPSMS'));
    amb.cache.ofertas.set(
      'CHIPSMS',
      oferta({ custoPremiumCentavos: 600n, custoPremiumBrlCentavos: 600n }),
    );
    amb.cache.taxas.set('CHIPSMS', { percentual: 99, amostra: 50, origem: 'MEDIDA' });
    const numero = await amb.solicitar.executar(entrada({ nivel: 'GOLD' }));
    expect(amb.registro.adaptador('CHIPSMS').compras[0]?.premium).toBe(true);
    expect(amb.tentativas.obter(numero.tentativaId).dados).toMatchObject({
      premium: true,
      custoCentavos: 600n,
    });
  });

  it('compra recusada vira FALHOU, conta falha e tenta o próximo', async () => {
    amb.registro.adaptador('SVN').compra = erro('SEM_NUMERO');
    const numero = await amb.solicitar.executar(entrada());
    const linhas = [...amb.tentativas.linhas.values()];
    expect(linhas.map((linha) => linha.status)).toEqual(['FALHOU', 'AGUARDANDO_CODIGO']);
    expect(linhas[0]?.dados.motivoFalha).toBe('SEM_NUMERO');
    expect(amb.provedores.porCodigo('SVN').dados.falhasSeguidas).toBe(1);
    expect(amb.tentativas.obter(numero.tentativaId).dados.provedorId).toBe('prov-sms24h');
  });

  it('tempo esgotado vira INCERTA e, sem mais candidatos, nível indisponível', async () => {
    amb.registro.adaptador('SVN').compra = erro('INDISPONIVEL', true);
    amb.registro.adaptador('SMS24H').compra = erro('SEM_SALDO');
    await expect(amb.solicitar.executar(entrada())).rejects.toMatchObject({
      codigo: 'PROVEDORES_SEM_NUMERO_DISPONIVEL',
      contexto: { nivel: 'BRONZE', candidatos: 2, recusas: ['SVN', 'SMS24H'] },
    });
    expect([...amb.tentativas.linhas.values()].map((linha) => linha.status)).toEqual([
      'INCERTA',
      'FALHOU',
    ]);
    expect(amb.provedores.porCodigo('SMS24H').estaRetirado(AGORA)).toBe(true);
    expect(amb.notificador.avisos[0]?.mensagem).toContain('sem saldo');
  });

  it('erro que não é do fornecedor sobe', async () => {
    amb.registro.adaptador('SVN').compra = new Error('bug');
    await expect(amb.solicitar.executar(entrada())).rejects.toThrow('bug');
  });

  it('não começa compra depois do prazo do orçamento', async () => {
    await expect(
      amb.solicitar.executar(entrada({ prazoOrcamentoEm: AGORA })),
    ).rejects.toMatchObject({ codigo: 'PROVEDORES_SEM_NUMERO_DISPONIVEL' });
    expect(amb.tentativas.linhas.size).toBe(0);
  });

  it('sucesso depois de falhas zera o contador do provedor', async () => {
    await amb.provedores.salvar(provedor('SVN', { falhasSeguidas: 2 }));
    await amb.solicitar.executar(entrada());
    expect(amb.provedores.porCodigo('SVN').dados.falhasSeguidas).toBe(0);
  });

  it('leitor exclui inativo, retirado, Simulado em produção, sem oferta e já usado no pedido', async () => {
    await amb.provedores.salvar(provedor('CHIPSMS', { ativo: false }));
    await amb.provedores.salvar(
      provedor('ONLINESIM', { retiradoAte: new Date(AGORA.getTime() + 1000) }),
    );
    await amb.provedores.salvar(provedor('SIMULADO'));
    for (const codigo of ['CHIPSMS', 'ONLINESIM', 'SIMULADO'] as const) {
      amb.cache.ofertas.set(codigo, oferta());
    }
    amb.registro.producao = true;
    await amb.tentativas.inserir(tentativa({ pedidoId: 'pedido-9', provedorId: 'prov-svn' }));
    amb.cache.taxas.set('SMS24H', { percentual: 91, amostra: 30, origem: 'MEDIDA' });

    const lidos = await amb.leitor.ler('pedido-9');
    expect(lidos.candidatos).toEqual([
      {
        codigo: 'SMS24H',
        prioridade: 10,
        disponivel: true,
        custoBrlCentavos: 400n,
        custoPremiumBrlCentavos: null,
        taxaEntregaPercentual: 91,
      },
    ]);
    const semPedido = await amb.leitor.ler(null);
    expect(semPedido.candidatos.map((candidato) => candidato.codigo).sort()).toEqual([
      'SMS24H',
      'SVN',
    ]);
    expect(semPedido.candidatos.find((c) => c.codigo === 'SVN')?.taxaEntregaPercentual).toBe(70);
  });

  it('disponibilidade por nível usa só o cache', async () => {
    expect(
      await amb.disponibilidade.executar({
        precosVendaCentavos: { BRONZE: 300n, GOLD: 1000n },
      }),
    ).toEqual({ BRONZE: true, SILVER: false, GOLD: true });
    expect(
      await amb.disponibilidade.executar({
        precosVendaCentavos: { BRONZE: 100n, SILVER: 1000n },
        pedidoId: 'pedido-x',
      }),
    ).toEqual({ BRONZE: false, SILVER: true, GOLD: false });
    expect(amb.registro.adaptador('SVN').operacoes).toEqual([]);
  });

  it('registrar falha de provedor sem linha não faz nada', async () => {
    await expect(
      amb.registrarFalha.executar({ provedorId: 'nao-existe', categoria: 'SEM_SALDO' }),
    ).resolves.toBeNull();
  });
});
