import { beforeEach, describe, expect, it } from '@jest/globals';
import { AmbienteProvedores } from '../../../../../test/falsos/provedores.ambiente';
import { provedor } from '../../../../../test/falsos/provedores.falsos';
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { dadosAtor } from './ator-plataforma';

const ator = { usuarioId: 'u1', ip: '10.0.0.1', rastreio: 'r1' };

describe('administração de provedores (contratos da 010)', () => {
  let amb: AmbienteProvedores;

  beforeEach(() => {
    amb = new AmbienteProvedores();
  });

  it('dadosAtor: usuário ou sistema, sem campos vazios', () => {
    expect(dadosAtor(ator)).toEqual({
      atorTipo: 'USUARIO',
      atorId: 'u1',
      ip: '10.0.0.1',
      rastreio: 'r1',
    });
    expect(dadosAtor({})).toEqual({ atorTipo: 'SISTEMA' });
  });

  it('configura provedor sem linha: cria, cifra credencial e segredo e audita os campos', async () => {
    const resultado = await amb.configurar.executar({
      codigo: 'CHIPSMS',
      credencial: 'token-secreto',
      segredoWebhook: 'segredo',
      configuracao: { servico: 'wa' },
      ator,
    });
    expect(resultado).toEqual({
      codigo: 'CHIPSMS',
      credencialConfigurada: true,
      segredoWebhookConfigurado: true,
      configuracao: { protocolo: 'CHIPSMS', servico: 'wa' },
      atualizadoEm: amb.relogio.agora(),
    });
    const salvo = amb.provedores.porCodigo('CHIPSMS');
    expect(salvo.dados.credencialCifrada).toBe(
      'cifrado(provedores:credencial:CHIPSMS)token-secreto',
    );
    expect(salvo.dados.segredoWebhookCifrado).toBe(
      'cifrado(provedores:segredo-webhook:CHIPSMS)segredo',
    );
    expect(salvo.dados.ativo).toBe(false);
    expect(amb.auditoria.entradas[0]).toMatchObject({
      acao: 'provedores.configurado',
      atorTipo: 'USUARIO',
      recursoId: 'CHIPSMS',
      dados: { camposAlterados: ['credencial', 'segredoWebhook', 'configuracao.servico'] },
    });
    expect(JSON.stringify(amb.auditoria.entradas)).not.toContain('token-secreto');
  });

  it('configura só a configuração de um provedor existente', async () => {
    await amb.provedores.salvar(provedor('SVN', { credencialCifrada: null }));
    const resultado = await amb.configurar.executar({ codigo: 'SVN', ator: {} });
    expect(resultado.credencialConfigurada).toBe(false);
    expect(resultado.segredoWebhookConfigurado).toBe(false);
    expect(amb.auditoria.entradas[0]?.dados).toEqual({ camposAlterados: [] });
  });

  it('código fora do catálogo é 404', async () => {
    await expect(amb.configurar.executar({ codigo: 'XPTO', ator })).rejects.toMatchObject({
      codigo: 'PROVEDORES_PROVEDOR_NAO_ENCONTRADO',
    });
  });

  it('ativa com credencial e configuração completa, e desativa', async () => {
    await amb.provedores.salvar(provedor('SVN', { ativo: false }));
    await amb.ativar.executar({ codigo: 'SVN', ator });
    expect(amb.provedores.porCodigo('SVN').dados.ativo).toBe(true);
    await amb.desativar.executar({ codigo: 'SVN', ator });
    expect(amb.provedores.porCodigo('SVN').dados.ativo).toBe(false);
    expect(amb.auditoria.entradas.map((entrada) => entrada.acao)).toEqual([
      'provedores.ativado',
      'provedores.desativado',
    ]);
  });

  it('não ativa sem configuração completa nem Simulado em produção', async () => {
    await amb.provedores.salvar(provedor('ONLINESIM', { ativo: false }));
    amb.validador.completa = false;
    await expect(amb.ativar.executar({ codigo: 'ONLINESIM', ator })).rejects.toMatchObject({
      codigo: 'PROVEDORES_CONFIGURACAO_INVALIDA',
    });
    amb.opcoes.producao = true;
    await expect(amb.ativar.executar({ codigo: 'SIMULADO', ator })).rejects.toMatchObject({
      codigo: 'PROVEDORES_SIMULADO_EM_PRODUCAO',
    });
    expect(amb.auditoria.entradas).toHaveLength(0);
  });

  it('desativar provedor sem linha cria a linha inativa', async () => {
    await amb.desativar.executar({ codigo: 'SMS24H', ator: {} });
    expect(amb.provedores.porCodigo('SMS24H').dados.ativo).toBe(false);
    expect(amb.auditoria.entradas[0]?.atorTipo).toBe('SISTEMA');
  });

  it('define a prioridade entre 1 e 100 e audita anterior e nova', async () => {
    await amb.prioridade.executar({ codigo: 'SVN', prioridade: 3, ator });
    expect(amb.provedores.porCodigo('SVN').dados.prioridade).toBe(3);
    expect(amb.auditoria.entradas[0]?.dados).toEqual({ anterior: 20, nova: 3 });
    for (const prioridade of [0, 101, 1.5]) {
      await expect(
        amb.prioridade.executar({ codigo: 'SVN', prioridade, ator }),
      ).rejects.toMatchObject({ codigo: 'VALIDACAO_ENTRADA_INVALIDA' });
    }
  });

  it('gera o token do webhook da OnlineSim: guarda só o hash e devolve a URL', async () => {
    const { url } = await amb.gerarToken.executar({ ator });
    expect(url).toBe('http://localhost:3399/v1/webhooks/provedores/onlinesim/tok');
    expect(amb.provedores.porCodigo('ONLINESIM').dados.tokenWebhookHash).toBe('hash:tok');
    expect(amb.auditoria.entradas[0]?.acao).toBe('provedores.token_webhook_gerado');
  });

  it('registra a cotação do dólar e ela passa a ser a vigente', async () => {
    const registrada = await amb.registrarCotacao.executar({
      valor: '5.5',
      informadaEm: '2026-12-03',
      ator,
    });
    expect(registrada).toEqual({ valor: '5.500000', informadaEm: '2026-12-03' });
    expect(amb.cotacoes.inseridas[0]?.registradaPorUsuarioId).toBe('u1');
    expect(amb.auditoria.entradas[0]?.dados).toEqual({
      valor: '5.500000',
      informadaEm: '2026-12-03',
    });
    const vigente = await amb.cotacaoVigente.executar();
    expect(vigente.cotacao.micro).toBe(5_500_000n);
    expect(vigente.desatualizada).toBe(false);

    await amb.registrarCotacao.executar({ valor: '5.6', informadaEm: '2026-12-03', ator: {} });
    expect(amb.cotacoes.inseridas[1]?.registradaPorUsuarioId).toBeNull();
    await expect(
      amb.registrarCotacao.executar({ valor: '50', informadaEm: '2026-12-03', ator }),
    ).rejects.toMatchObject({ codigo: 'PROVEDORES_COTACAO_INVALIDA' });
  });

  it('sem cotação registrada usa a do ambiente e avisa quando velha', async () => {
    const vigente = await amb.cotacaoVigente.executar();
    expect(vigente.cotacao.origem).toBe('AMBIENTE');
    expect(vigente.cotacao.formatar()).toBe('5.430000');
    expect(vigente.desatualizada).toBe(false);
    amb.relogio.avancarSegundos(30 * 86_400);
    expect((await amb.cotacaoVigente.executar()).desatualizada).toBe(true);
    await amb.cotacoes.inserir({
      id: 'c',
      cotacao: CotacaoDolar.deTexto('6', '2026-12-30', 'REGISTRADA'),
      registradaPorUsuarioId: null,
      criadoEm: new Date(),
    });
    expect((await amb.cotacaoVigente.executar()).cotacao.origem).toBe('REGISTRADA');
  });
});
