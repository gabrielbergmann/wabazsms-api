import { describe, expect, it } from '@jest/globals';
import { kitIntegracoes } from '../../../../../test/falsos/integracoes';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import type { TipoEventoWebhook } from '../../dominio/tipo-evento-webhook';
import { TentativaWebhookSemSucesso } from './entregar-webhook.caso-de-uso';

async function codigoDe(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

const EVENTO_CODIGO = {
  tipo: 'pedido.codigo_recebido' as const,
  organizacaoId: 'o1',
  pedidoId: 'p1',
  ocorridoEm: new Date('2026-12-03T12:01:30.123Z'),
};

function preparar(opcoes: Parameters<typeof kitIntegracoes>[0] = {}) {
  const kit = kitIntegracoes(opcoes);
  const criar = (
    eventos: TipoEventoWebhook[] = ['pedido.codigo_recebido'],
    url = 'https://cliente.exemplo.com/webhooks?token=abc',
  ) =>
    kit.casos.criarWebhook.executar({
      organizacaoId: 'o1',
      usuarioId: 'u1',
      url,
      descricao: 'Produção',
      eventos,
      ip: '203.0.113.1',
      rastreio: 'req-1',
    });
  /** Roda o job como a fila: repete enquanto a tentativa pede nova chance. */
  const rodarCiclo = async (entregaId: string, tentativas = kit.opcoes.webhooksTentativas) => {
    for (let tentativa = 1; tentativa <= tentativas; tentativa += 1) {
      try {
        return await kit.casos.entregar.executar({
          entregaId,
          tentativaDoCiclo: tentativa,
          tentativasDoCiclo: tentativas,
        });
      } catch (erro) {
        if (!(erro instanceof TentativaWebhookSemSucesso)) throw erro;
      }
    }
    throw new Error('ciclo sem desfecho');
  };
  return { kit, criar, rodarCiclo };
}

describe('cadastro de webhooks', () => {
  it('cria com segredo mostrado uma vez e guardado cifrado (RF17)', async () => {
    const { kit, criar } = preparar();
    const criado = await criar(['pedido.expirado', 'pedido.numero_obtido']);
    expect(criado.segredo).toMatch(/^whsec_.{43}$/);
    expect(criado.visao).toMatchObject({
      url: 'https://cliente.exemplo.com/webhooks?token=abc',
      descricao: 'Produção',
      eventos: ['pedido.numero_obtido', 'pedido.expirado'],
      ativo: true,
      falhasSeguidas: 0,
    });
    expect(JSON.stringify(criado.visao)).not.toContain('whsec_');
    const guardado = kit.webhooks.porId.get(criado.visao.id)?.paraProps();
    expect(guardado?.segredoCifrado).not.toContain(criado.segredo);
    expect(
      kit.cifrador.decifrar(guardado?.segredoCifrado ?? '', `webhook-segredo:${criado.visao.id}`),
    ).toBe(criado.segredo);
    expect(kit.auditoria.registros[0]).toMatchObject({
      acao: 'integracoes.webhook_criado',
      dados: { host: 'cliente.exemplo.com' },
    });
    expect(JSON.stringify(kit.auditoria.registros)).not.toContain('token=abc');
  });

  it.each([
    'http://cliente.exemplo.com/',
    'https://user:pw@x.com',
    'https://127.0.0.1',
    'https://[::1]',
    'https://localhost',
  ])('recusa %p em produção (RF18)', async (url) => {
    const { criar } = preparar();
    expect(await codigoDe(criar(undefined, url))).toBe('WEBHOOK_URL_NAO_PERMITIDA');
  });

  it('com rede privada permitida e sem https obrigatório aceita receptor local', async () => {
    const { criar } = preparar({ exigirHttps: false, redePrivadaPermitida: true });
    expect(await codigoDe(criar(undefined, 'http://127.0.0.1:3999/receber'))).toBe('SEM_ERRO');
  });

  it('recusa acima do limite (RF19), lista, consulta, altera e remove', async () => {
    const { kit, criar } = preparar();
    const primeiro = await criar();
    await criar();
    expect(await codigoDe(criar())).toBe('WEBHOOK_LIMITE');

    expect(await kit.casos.listarWebhooks.executar({ organizacaoId: 'o1' })).toHaveLength(2);
    expect(
      await codigoDe(
        kit.casos.obterWebhook.executar({ organizacaoId: 'o2', webhookId: primeiro.visao.id }),
      ),
    ).toBe('WEBHOOK_NAO_ENCONTRADO');

    const desativado = await kit.casos.atualizarWebhook.executar({
      organizacaoId: 'o1',
      webhookId: primeiro.visao.id,
      usuarioId: 'u1',
      url: 'https://outro.exemplo.com/w',
      descricao: null,
      eventos: ['pedido.cancelado'],
      ativo: false,
    });
    expect(desativado).toMatchObject({
      url: 'https://outro.exemplo.com/w',
      descricao: null,
      eventos: ['pedido.cancelado'],
      ativo: false,
    });
    const semMudanca = await kit.casos.atualizarWebhook.executar({
      organizacaoId: 'o1',
      webhookId: primeiro.visao.id,
      usuarioId: 'u1',
    });
    expect(semMudanca.url).toBe('https://outro.exemplo.com/w');
    expect(kit.auditoria.registros.at(-2)).toMatchObject({
      acao: 'integracoes.webhook_atualizado',
      dados: { campos: ['url', 'descricao', 'eventos', 'ativo'], ativo: false },
    });

    await kit.casos.removerWebhook.executar({
      organizacaoId: 'o1',
      webhookId: primeiro.visao.id,
      usuarioId: 'u1',
    });
    expect(
      await codigoDe(
        kit.casos.obterWebhook.executar({ organizacaoId: 'o1', webhookId: primeiro.visao.id }),
      ),
    ).toBe('WEBHOOK_NAO_ENCONTRADO');
    expect(kit.auditoria.acoes()).toContain('integracoes.webhook_removido');
  });

  it('rotacionar devolve segredo novo e as próximas entregas assinam com ele (RF19)', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    const criado = await criar();
    const { segredo } = await kit.casos.rotacionarSegredo.executar({
      organizacaoId: 'o1',
      webhookId: criado.visao.id,
      usuarioId: 'u1',
    });
    expect(segredo).not.toBe(criado.segredo);
    expect(kit.auditoria.acoes()).toContain('integracoes.webhook_segredo_rotacionado');
    const { entregaId } = await kit.casos.testarWebhook.executar({
      organizacaoId: 'o1',
      webhookId: criado.visao.id,
    });
    await rodarCiclo(entregaId);
    const assinatura = kit.cliente.envios[0]?.cabecalhos['X-WabazSMS-Assinatura'] ?? '';
    expect(assinatura.startsWith(`v1=${segredo}|`)).toBe(true);
  });
});

describe('registro e entrega de eventos', () => {
  it('cria uma entrega por webhook inscrito, com o mesmo eventoId, sem duplicar (RF20)', async () => {
    const { kit, criar } = preparar({ webhooksMaximoPorOrganizacao: 5 });
    await criar(['pedido.codigo_recebido']);
    await criar(['pedido.codigo_recebido', 'pedido.expirado']);
    await criar(['pedido.expirado']);
    expect(await kit.casos.registrarEvento.executar(EVENTO_CODIGO)).toBe(2);
    expect(await kit.casos.registrarEvento.executar(EVENTO_CODIGO)).toBe(0);
    const entregas = [...kit.entregas.porId.values()];
    expect(entregas).toHaveLength(2);
    expect(new Set(entregas.map((entrega) => entrega.eventoId)).size).toBe(1);
    expect(entregas[0]?.corpo).toBe(entregas[1]?.corpo);
    expect(entregas[0]?.eventoOrigem).toBe('pedido.codigo_recebido:p1:2026-12-03T12:01:30.123Z');
    expect(JSON.parse(entregas[0]?.corpo ?? '{}')).toMatchObject({
      tipo: 'pedido.codigo_recebido',
      criadoEm: '2026-12-03T12:01:30.123Z',
      dados: { pedido: { id: 'p1', codigoRecebido: '482915' } },
    });
    expect(kit.agendador.entregas).toEqual(entregas.map((entrega) => entrega.id));
    expect(kit.linhas.join('\n')).not.toContain('482915');
  });

  it('não consulta o pedido sem webhook inscrito e ignora pedido que sumiu', async () => {
    const { kit, criar } = preparar();
    expect(await kit.casos.registrarEvento.executar(EVENTO_CODIGO)).toBe(0);
    await criar();
    expect(await kit.casos.registrarEvento.executar({ ...EVENTO_CODIGO, pedidoId: 'sumiu' })).toBe(
      0,
    );
  });

  it('pedido.numero_obtido sem código e recarga com o saldo do evento (RF28)', async () => {
    const { kit, criar } = preparar();
    await criar(['pedido.numero_obtido', 'carteira.recarga_confirmada']);
    await kit.casos.registrarEvento.executar({ ...EVENTO_CODIGO, tipo: 'pedido.numero_obtido' });
    await kit.casos.registrarEvento.executar({
      tipo: 'carteira.recarga_confirmada',
      organizacaoId: 'o1',
      recargaId: 'r1',
      valorCentavos: 5000,
      saldoDisponivelCentavos: 9000,
      ocorridoEm: EVENTO_CODIGO.ocorridoEm,
    });
    const [numero, recarga] = [...kit.entregas.porId.values()];
    expect(numero?.corpo).not.toContain('codigoRecebido');
    expect(JSON.parse(recarga?.corpo ?? '{}')).toMatchObject({
      tipo: 'carteira.recarga_confirmada',
      dados: { recarga: { id: 'r1', valorCentavos: 5000 }, saldoDisponivelCentavos: 9000 },
    });
  });

  it('envia com os cabeçalhos e a assinatura do corpo gravado (RF21)', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    const criado = await criar();
    await kit.casos.registrarEvento.executar(EVENTO_CODIGO);
    const [entrega] = [...kit.entregas.porId.values()];
    if (entrega === undefined) throw new Error('sem entrega');
    expect(await rodarCiclo(entrega.id)).toBe('ENTREGUE');
    const envio = kit.cliente.envios[0];
    const timestamp = String(Math.floor(kit.relogio.agora().getTime() / 1000));
    expect(envio).toMatchObject({
      url: criado.visao.url,
      corpo: entrega.corpo,
      tempoLimiteMs: 10_000,
      cabecalhos: {
        'Content-Type': 'application/json',
        'User-Agent': 'WabazSMS-Webhooks/1',
        'X-WabazSMS-Evento': 'pedido.codigo_recebido',
        'X-WabazSMS-Evento-Id': entrega.eventoId,
        'X-WabazSMS-Entrega-Id': entrega.id,
        'X-WabazSMS-Timestamp': timestamp,
        'X-WabazSMS-Assinatura': `v1=${criado.segredo}|${timestamp}|${String(entrega.corpo.length)}`,
      },
    });
    const log = kit.linhas.join('\n');
    expect(log).toContain('tentativa de entrega de webhook');
    expect(log).not.toContain('482915');
    expect(log).not.toContain(criado.segredo);
  });

  it('302 e 500 contam como falha; a última tentativa marca FALHOU (RF22, RF23)', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    await criar();
    await kit.casos.registrarEvento.executar(EVENTO_CODIGO);
    const [entrega] = [...kit.entregas.porId.values()];
    if (entrega === undefined) throw new Error('sem entrega');
    kit.cliente.respostas.push(
      { statusHttp: 302, duracaoMs: 7, erro: 'resposta 302' },
      ...Array.from({ length: 7 }, () => ({ statusHttp: 500, duracaoMs: 9, erro: 'resposta 500' })),
    );
    expect(await rodarCiclo(entrega.id)).toBe('FALHOU');
    expect(kit.cliente.envios).toHaveLength(8);
    expect(kit.entregas.tentativasGravadas.map((tentativa) => tentativa.statusHttp)).toEqual([
      302, 500, 500, 500, 500, 500, 500, 500,
    ]);
    const detalhe = await kit.casos.obterEntrega.executar({
      organizacaoId: 'o1',
      webhookId: entrega.webhookId,
      entregaId: entrega.id,
    });
    expect(detalhe.entrega.status).toBe('FALHOU');
    expect(detalhe.tentativas[0]).toMatchObject({ numero: 1, statusHttp: 302, duracaoMs: 7 });
    expect(kit.webhooks.porId.get(entrega.webhookId)?.falhasSeguidas).toBe(1);
  });

  it('falhas seguidas desativam, notificam e param novas entregas; sucesso zera (RF24)', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    const criado = await criar();
    const falharUmEvento = async (segundo: number) => {
      await kit.casos.registrarEvento.executar({
        ...EVENTO_CODIGO,
        ocorridoEm: new Date(EVENTO_CODIGO.ocorridoEm.getTime() + segundo * 1000),
      });
      const ultima = [...kit.entregas.porId.values()].at(-1);
      kit.cliente.respostas.push({ statusHttp: null, duracaoMs: 10_000, erro: 'tempo limite' });
      return rodarCiclo(ultima?.id ?? '', 1);
    };
    await falharUmEvento(1);
    await kit.casos.registrarEvento.executar({
      ...EVENTO_CODIGO,
      ocorridoEm: new Date(EVENTO_CODIGO.ocorridoEm.getTime() + 2000),
    });
    await rodarCiclo([...kit.entregas.porId.values()].at(-1)?.id ?? '', 1);
    expect(kit.webhooks.porId.get(criado.visao.id)?.falhasSeguidas).toBe(0);

    await falharUmEvento(3);
    await falharUmEvento(4);
    expect(kit.notificador.avisos).toHaveLength(0);
    await falharUmEvento(5);
    const webhook = kit.webhooks.porId.get(criado.visao.id)?.paraProps();
    expect(webhook).toMatchObject({ ativo: false, falhasSeguidas: 3 });
    expect(webhook?.desativadoMotivo).toContain('3 entregas');
    expect(kit.notificador.avisos[0]).toMatchObject({
      webhookId: criado.visao.id,
      falhasSeguidas: 3,
    });
    expect(kit.auditoria.registros.at(-1)).toMatchObject({
      acao: 'integracoes.webhook_desativado',
      atorTipo: 'SISTEMA',
    });
    expect(
      await kit.casos.registrarEvento.executar({
        ...EVENTO_CODIGO,
        ocorridoEm: new Date(EVENTO_CODIGO.ocorridoEm.getTime() + 6000),
      }),
    ).toBe(0);
  });

  it('entrega de webhook inativo ou removido termina FALHOU sem enviar', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    const criado = await criar();
    await kit.casos.registrarEvento.executar(EVENTO_CODIGO);
    const [entrega] = [...kit.entregas.porId.values()];
    await kit.casos.atualizarWebhook.executar({
      organizacaoId: 'o1',
      webhookId: criado.visao.id,
      usuarioId: 'u1',
      ativo: false,
    });
    expect(await rodarCiclo(entrega?.id ?? '')).toBe('FALHOU');
    expect(kit.cliente.envios).toHaveLength(0);
    expect(kit.entregas.porId.get(entrega?.id ?? '')?.paraProps()).toMatchObject({
      status: 'FALHOU',
      ultimoErro: 'webhook inativo ou removido',
    });
    expect(kit.webhooks.porId.get(criado.visao.id)?.falhasSeguidas).toBe(0);
    expect(await rodarCiclo(entrega?.id ?? '')).toBe('IGNORADA');
    expect(await rodarCiclo('nao-existe')).toBe('IGNORADA');
  });

  it('entrega apagada ou encerrada durante o envio não grava tentativa', async () => {
    const { kit, criar } = preparar();
    await criar();
    await kit.casos.registrarEvento.executar(EVENTO_CODIGO);
    const [entrega] = [...kit.entregas.porId.values()];
    const id = entrega?.id ?? '';
    kit.cliente.enviar = (envio) => {
      kit.cliente.envios.push(envio);
      kit.entregas.porId.delete(id);
      return Promise.resolve({ statusHttp: 200, duracaoMs: 1, erro: null });
    };
    expect(
      await kit.casos.entregar.executar({
        entregaId: id,
        tentativaDoCiclo: 1,
        tentativasDoCiclo: 8,
      }),
    ).toBe('IGNORADA');
    expect(kit.entregas.tentativasGravadas).toHaveLength(0);
  });

  it('webhook removido depois da tentativa não conta falha', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    const criado = await criar();
    await kit.casos.registrarEvento.executar(EVENTO_CODIGO);
    const [entrega] = [...kit.entregas.porId.values()];
    kit.cliente.enviar = (envio) => {
      kit.cliente.envios.push(envio);
      kit.webhooks.porId.delete(criado.visao.id);
      return Promise.resolve({ statusHttp: 500, duracaoMs: 1, erro: 'resposta 500' });
    };
    expect(await rodarCiclo(entrega?.id ?? '', 1)).toBe('FALHOU');
  });

  it('reenvio usa o mesmo evento e corpo e exige webhook ativo e entrega encerrada (RF25)', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    const criado = await criar();
    await kit.casos.registrarEvento.executar(EVENTO_CODIGO);
    const [entrega] = [...kit.entregas.porId.values()];
    const chave = { organizacaoId: 'o1', webhookId: criado.visao.id, entregaId: entrega?.id ?? '' };
    expect(await codigoDe(kit.casos.reenviarEntrega.executar(chave))).toBe(
      'WEBHOOK_ENTREGA_EM_ANDAMENTO',
    );
    kit.cliente.respostas.push({ statusHttp: 500, duracaoMs: 1, erro: 'resposta 500' });
    await rodarCiclo(chave.entregaId, 1);
    expect(await kit.casos.reenviarEntrega.executar(chave)).toEqual({ entregaId: chave.entregaId });
    expect(kit.agendador.reenvios).toEqual([{ entregaId: chave.entregaId, reenvio: 1 }]);
    expect(await rodarCiclo(chave.entregaId)).toBe('ENTREGUE');
    const [primeiro, segundo] = kit.cliente.envios;
    expect(segundo?.corpo).toBe(primeiro?.corpo);
    expect(segundo?.cabecalhos['X-WabazSMS-Evento-Id']).toBe(
      primeiro?.cabecalhos['X-WabazSMS-Evento-Id'],
    );
    expect(kit.entregas.tentativasGravadas.map((tentativa) => tentativa.numero)).toEqual([1, 2]);

    await kit.casos.atualizarWebhook.executar({ ...chave, usuarioId: 'u1', ativo: false });
    expect(await codigoDe(kit.casos.reenviarEntrega.executar(chave))).toBe('WEBHOOK_INATIVO');
    expect(
      await codigoDe(kit.casos.reenviarEntrega.executar({ ...chave, entregaId: 'outra' })),
    ).toBe('WEBHOOK_ENTREGA_NAO_ENCONTRADA');
    expect(
      await codigoDe(kit.casos.reenviarEntrega.executar({ ...chave, organizacaoId: 'o2' })),
    ).toBe('WEBHOOK_NAO_ENCONTRADO');
  });

  it('teste cria entrega webhook.teste só com webhook ativo (RF26)', async () => {
    const { kit, criar, rodarCiclo } = preparar();
    const criado = await criar();
    const { entregaId } = await kit.casos.testarWebhook.executar({
      organizacaoId: 'o1',
      webhookId: criado.visao.id,
    });
    expect(kit.agendador.entregas).toEqual([entregaId]);
    await rodarCiclo(entregaId);
    expect(kit.cliente.envios[0]?.cabecalhos['X-WabazSMS-Evento']).toBe('webhook.teste');
    expect(JSON.parse(kit.cliente.envios[0]?.corpo ?? '{}')).toMatchObject({
      dados: { mensagem: 'Teste de webhook do WabazSMS.' },
    });
    await kit.casos.atualizarWebhook.executar({
      organizacaoId: 'o1',
      webhookId: criado.visao.id,
      usuarioId: 'u1',
      ativo: false,
    });
    expect(
      await codigoDe(
        kit.casos.testarWebhook.executar({ organizacaoId: 'o1', webhookId: criado.visao.id }),
      ),
    ).toBe('WEBHOOK_INATIVO');
  });

  it('lista entregas com filtros e apaga as antigas pela retenção (RNF05)', async () => {
    const { kit, criar } = preparar();
    const criado = await criar(['pedido.codigo_recebido', 'pedido.expirado']);
    await kit.casos.registrarEvento.executar(EVENTO_CODIGO);
    await kit.casos.registrarEvento.executar({ ...EVENTO_CODIGO, tipo: 'pedido.expirado' });
    const todas = await kit.casos.listarEntregas.executar({
      organizacaoId: 'o1',
      webhookId: criado.visao.id,
      pagina: 1,
      tamanho: 20,
    });
    expect(todas.total).toBe(2);
    const filtradas = await kit.casos.listarEntregas.executar({
      organizacaoId: 'o1',
      webhookId: criado.visao.id,
      status: 'PENDENTE',
      tipoEvento: 'pedido.expirado',
      pagina: 1,
      tamanho: 20,
    });
    expect(filtradas).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });
    expect(
      await codigoDe(
        kit.casos.listarEntregas.executar({
          organizacaoId: 'o2',
          webhookId: criado.visao.id,
          pagina: 1,
          tamanho: 20,
        }),
      ),
    ).toBe('WEBHOOK_NAO_ENCONTRADO');

    kit.relogio.avancar(29 * 24 * 3600);
    expect(await kit.casos.limparEntregas.executar()).toBe(0);
    kit.relogio.avancar(2 * 24 * 3600);
    expect(await kit.casos.limparEntregas.executar()).toBe(2);
  });
});
