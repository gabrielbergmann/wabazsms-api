import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { describe, expect, it } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import type { OpenAPIObject } from '@nestjs/swagger';
import { kitIntegracoes } from '../../../../test/falsos/integracoes';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import {
  obterContextoRequisicao,
  type RequisicaoHttp,
} from '../../../compartilhado/apresentacao/contexto-requisicao';
import { IdentidadeRequisicao } from '../../../compartilhado/apresentacao/identidade-requisicao';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import type { AutorChaveApi } from '../aplicacao/contratos-publicos';
import type { EscopoChaveApi } from '../dominio/escopo-chave-api';
import { ChavesApiControlador } from './chaves-api.controlador';
import { EscoposChaveApi } from './escopos-chave-api.decorator';
import { GuardaChaveApi } from './guarda-chave-api';
import {
  chaveApiCriadaEsquema,
  chaveApiRespostaEsquema,
  criarPedidoPublicoEsquema,
  entregaWebhookDetalheEsquema,
  listaChavesApiEsquema,
  listaWebhooksEsquema,
  paginaEntregasWebhookEsquema,
  saldoPublicoEsquema,
  webhookCriadoEsquema,
} from './integracoes.esquemas';
import {
  AVISO_CHAVE_CRIADA,
  autorDaChave,
  filtroPedidosPublicos,
  organizacaoAtiva,
} from './mapeadores';
import {
  complementarOpenApiIntegracoes,
  TAG_API_PUBLICA,
  VERIFICACAO_ASSINATURA_WEBHOOK,
} from './openapi-integracoes';
import { PublicaCarteiraControlador } from './publica-carteira.controlador';
import { PublicaPedidosControlador } from './publica-pedidos.controlador';
import { PublicaPrecosControlador } from './publica-precos.controlador';
import { ERROS_AUTENTICACAO_CHAVE, RespostasErro } from './respostas-erro.decorator';
import { WebhooksControlador } from './webhooks.controlador';

const ORGANIZACAO_ID = '0193a3f2-0000-7000-8000-0000000000aa';
const ADMIN_ID = '0193a3f2-0000-7000-8000-0000000000bb';

/** Chave dos metadados do `@ApiResponse` (`METADADO_RESPOSTAS_SWAGGER`, não exportado pelo pacote). */
const METADADO_RESPOSTAS_SWAGGER = 'swagger/apiResponse';

const ADMIN: UsuarioAutenticado = {
  usuarioId: ADMIN_ID,
  sessaoId: 's1',
  organizacaoId: ORGANIZACAO_ID,
  perfilPlataforma: null,
  segundoFatorVerificado: true,
  emailConfirmado: true,
  cadastroCompleto: true,
  doisFatoresAtivo: false,
  ip: '203.0.113.7',
  requestId: 'req-1',
};

type Kit = ReturnType<typeof kitIntegracoes>;

function kit(): Kit {
  const novo = kitIntegracoes();
  novo.usuarios.nomesPorId.set(ADMIN_ID, 'Ana Admin');
  novo.acesso.admins.add(`${ORGANIZACAO_ID}:${ADMIN_ID}`);
  return novo;
}

const chaves = (k: Kit): ChavesApiControlador =>
  new ChavesApiControlador(k.casos.criarChave, k.casos.listarChaves, k.casos.revogarChave);

const webhooks = (k: Kit): WebhooksControlador =>
  new WebhooksControlador(
    k.casos.criarWebhook,
    k.casos.listarWebhooks,
    k.casos.obterWebhook,
    k.casos.atualizarWebhook,
    k.casos.rotacionarSegredo,
    k.casos.removerWebhook,
    k.casos.testarWebhook,
    k.casos.listarEntregas,
    k.casos.obterEntrega,
    k.casos.reenviarEntrega,
  );

describe('ChavesApiControlador (RF01 a RF03)', () => {
  it('cria a chave com o aviso e só devolve a chave completa nesta resposta', async () => {
    const k = kit();
    const controlador = chaves(k);
    const criada = await controlador.criar(
      { nome: 'Integração WABAZ', escopos: ['PEDIDOS_LER'], ipsPermitidos: ['203.0.113.10'] },
      ADMIN,
    );
    expect(chaveApiCriadaEsquema.safeParse(criada).success).toBe(true);
    expect(criada.aviso).toBe(AVISO_CHAVE_CRIADA);
    expect(criada.chave.startsWith(`${criada.prefixo}_`)).toBe(true);
    expect(k.auditoria.registros[0]).toMatchObject({ ip: ADMIN.ip, rastreio: ADMIN.requestId });

    const lista = await controlador.listar(ADMIN);
    expect(listaChavesApiEsquema.safeParse(lista).success).toBe(true);
    expect(JSON.stringify(lista)).not.toContain(criada.chave);
    expect(lista.itens[0]).toMatchObject({
      situacao: 'ATIVA',
      criadaPor: { id: ADMIN_ID, nome: 'Ana Admin' },
      revogadaEm: null,
    });

    const revogada = await controlador.revogar({ id: criada.id }, ADMIN);
    expect(chaveApiRespostaEsquema.safeParse(revogada).success).toBe(true);
    expect(revogada.situacao).toBe('REVOGADA');
    expect(revogada.revogadaEm).not.toBeNull();
  });

  it('sem ipsPermitidos cria a chave sem lista de IPs', async () => {
    const criada = await chaves(kit()).criar({ nome: 'Sem IP', escopos: ['CARTEIRA_LER'] }, ADMIN);
    expect(criada.ipsPermitidos).toEqual([]);
  });

  it('sem organização ativa recusa', () => {
    expect(() => organizacaoAtiva({ ...ADMIN, organizacaoId: null })).toThrow(
      expect.objectContaining({ codigo: 'ACESSO_SEM_ORGANIZACAO_ATIVA' }),
    );
  });
});

describe('WebhooksControlador (RF17 a RF26)', () => {
  it('cadastra, lista, altera, rotaciona, testa, mostra entregas, reenvia e remove', async () => {
    const k = kit();
    const controlador = webhooks(k);
    const criado = await controlador.criar(
      { url: 'https://receptor.exemplo.dev/hook?token=abc', eventos: ['pedido.codigo_recebido'] },
      ADMIN,
    );
    expect(webhookCriadoEsquema.safeParse(criado).success).toBe(true);
    expect(criado.segredo).toMatch(/^whsec_/);
    expect(criado.descricao).toBeNull();

    const lista = await controlador.listar(ADMIN);
    expect(listaWebhooksEsquema.safeParse(lista).success).toBe(true);
    expect(JSON.stringify(lista)).not.toContain(criado.segredo);
    expect(await controlador.obter({ id: criado.id }, ADMIN)).toEqual(lista.itens[0]);

    const alterado = await controlador.atualizar(
      { id: criado.id },
      { descricao: 'Produção', eventos: ['pedido.cancelado', 'pedido.expirado'] },
      ADMIN,
    );
    expect(alterado).toMatchObject({
      descricao: 'Produção',
      eventos: ['pedido.cancelado', 'pedido.expirado'],
    });
    const completo = await controlador.atualizar(
      { id: criado.id },
      {
        url: 'https://outro.exemplo.dev/x',
        descricao: null,
        eventos: ['pedido.cancelado'],
        ativo: true,
      },
      ADMIN,
    );
    expect(completo).toMatchObject({ url: 'https://outro.exemplo.dev/x', descricao: null });

    const { segredo } = await controlador.rotacionar({ id: criado.id }, ADMIN);
    expect(segredo).toMatch(/^whsec_/);
    expect(segredo).not.toBe(criado.segredo);

    const { entregaId } = await controlador.testar({ id: criado.id }, ADMIN);
    expect(k.agendador.entregas).toEqual([entregaId]);
    k.cliente.respostas.push({ statusHttp: 500, duracaoMs: 12, erro: 'resposta HTTP 500' });
    await k.casos.entregar.executar({ entregaId, tentativaDoCiclo: 8, tentativasDoCiclo: 8 });

    const pagina = await controlador.entregas(
      { id: criado.id },
      { pagina: 1, tamanho: 20, status: 'FALHOU', tipoEvento: 'webhook.teste' },
      ADMIN,
    );
    expect(paginaEntregasWebhookEsquema.safeParse(pagina).success).toBe(true);
    expect(pagina.itens.map((item) => item.status)).toEqual(['FALHOU']);
    expect(
      (await controlador.entregas({ id: criado.id }, { pagina: 1, tamanho: 20 }, ADMIN)).total,
    ).toBe(1);

    const detalhe = await controlador.entrega({ id: criado.id, entregaId }, ADMIN);
    expect(entregaWebhookDetalheEsquema.safeParse(detalhe).success).toBe(true);
    expect(detalhe).toMatchObject({ tentativas: 1, ultimoStatusHttp: 500, entregueEm: null });
    expect(detalhe.historicoTentativas).toEqual([
      expect.objectContaining({ numero: 1, statusHttp: 500, duracaoMs: 12 }),
    ]);
    expect(JSON.parse(detalhe.corpo)).toMatchObject({ tipo: 'webhook.teste' });

    expect(await controlador.reenviar({ id: criado.id, entregaId }, ADMIN)).toEqual({ entregaId });
    expect(k.agendador.reenvios).toEqual([{ entregaId, reenvio: 1 }]);

    await controlador.remover({ id: criado.id }, ADMIN);
    expect((await controlador.listar(ADMIN)).itens).toEqual([]);
    expect(k.auditoria.acoes()).toEqual(
      expect.arrayContaining([
        'integracoes.webhook_criado',
        'integracoes.webhook_atualizado',
        'integracoes.webhook_segredo_rotacionado',
        'integracoes.webhook_removido',
      ]),
    );
  });

  it('entrega entregue mostra a data da entrega', async () => {
    const k = kit();
    const controlador = webhooks(k);
    const criado = await controlador.criar(
      { url: 'https://receptor.exemplo.dev/hook', descricao: 'ok', eventos: ['pedido.expirado'] },
      ADMIN,
    );
    const { entregaId } = await controlador.testar({ id: criado.id }, ADMIN);
    await k.casos.entregar.executar({ entregaId, tentativaDoCiclo: 1, tentativasDoCiclo: 8 });
    const detalhe = await controlador.entrega({ id: criado.id, entregaId }, ADMIN);
    expect(detalhe.status).toBe('ENTREGUE');
    expect(detalhe.entregueEm).not.toBeNull();
  });
});

describe('rotas públicas (RF13, RF14)', () => {
  const AUTOR: AutorChaveApi = {
    organizacaoId: ORGANIZACAO_ID,
    usuarioId: ADMIN_ID,
    chaveApiId: 'chave-1',
    ip: '198.51.100.7',
    rastreio: 'req-9',
  };

  it('pedidos: repassam a organização da chave e o autor aos casos de uso', async () => {
    const k = kit();
    const controlador = new PublicaPedidosControlador(
      k.casos.criarPedido,
      k.casos.listarPedidos,
      k.casos.obterPedido,
      k.casos.novoSms,
      k.casos.cancelarPedido,
    );
    expect((await controlador.criar({ nivel: 'GOLD' }, AUTOR)).id).toBe('p-novo');
    await controlador.listar(
      { pagina: 2, tamanho: 10, status: ['CANCELADO'], nivel: 'BRONZE' },
      AUTOR,
    );
    expect((await controlador.obter({ id: 'p1' }, AUTOR)).id).toBe('p1');
    expect((await controlador.novoSms({ id: 'p1' }, AUTOR)).id).toBe('p1');
    expect((await controlador.cancelar({ id: 'p1' }, AUTOR)).id).toBe('p1');
    expect(k.pedidos.chamadas).toEqual([
      { operacao: 'criar', argumentos: [AUTOR, 'GOLD'] },
      {
        operacao: 'listar',
        argumentos: [
          ORGANIZACAO_ID,
          { pagina: 2, tamanho: 10, status: ['CANCELADO'], nivel: 'BRONZE' },
        ],
      },
      { operacao: 'obter', argumentos: [ORGANIZACAO_ID, 'p1'] },
      { operacao: 'solicitarNovoSms', argumentos: [ORGANIZACAO_ID, 'p1'] },
      { operacao: 'cancelar', argumentos: [AUTOR, 'p1'] },
    ]);
  });

  it('o corpo da criação aceita só { nivel } (ativacaoWaba é recusado)', () => {
    expect(criarPedidoPublicoEsquema.safeParse({ nivel: 'SILVER' }).success).toBe(true);
    expect(
      criarPedidoPublicoEsquema.safeParse({
        nivel: 'SILVER',
        ativacaoWaba: { wabaId: crypto.randomUUID(), nomeExibicao: 'Loja' },
      }).success,
    ).toBe(false);
  });

  it('saldo e preços', async () => {
    const k = kit();
    const saldo = await new PublicaCarteiraControlador(k.casos.saldo).saldo(AUTOR);
    expect(saldoPublicoEsquema.safeParse(saldo).success).toBe(true);
    expect(await new PublicaPrecosControlador(k.casos.precos).consultar()).toEqual({
      itens: [{ nivel: 'BRONZE', precoCentavos: 900, disponivel: true }],
    });
  });

  it('filtro da listagem só leva os campos informados', () => {
    expect(filtroPedidosPublicos({ pagina: 1, tamanho: 20 })).toEqual({ pagina: 1, tamanho: 20 });
    expect(
      filtroPedidosPublicos({ pagina: 1, tamanho: 5, de: '2026-12-01', ate: '2026-12-07' }),
    ).toEqual({ pagina: 1, tamanho: 5, de: '2026-12-01', ate: '2026-12-07' });
  });
});

// ------------------------------------------------------------------- guarda da chave de API

function requisicao(
  autorizacao: string | undefined,
  ip = '198.51.100.7',
): RequisicaoHttp & {
  get(nome: string): string | undefined;
} {
  const req = new IncomingMessage(new Socket()) as RequisicaoHttp & {
    get(nome: string): string | undefined;
  };
  req.ip = ip;
  req.id = 'req-guarda';
  req.get = (nome) => (nome.toLowerCase() === 'authorization' ? autorizacao : undefined);
  return req;
}

class RotasFalsas {
  @EscoposChaveApi('CARTEIRA_LER')
  saldo(): void {
    return undefined;
  }

  precos(): void {
    return undefined;
  }
}

function execucao(
  req: RequisicaoHttp,
  rota: 'saldo' | 'precos',
): { contexto: ExecutionContextHost; cabecalhos: Record<string, string> } {
  const cabecalhos: Record<string, string> = {};
  const res = {
    setHeader: (nome: string, valor: string) => {
      cabecalhos[nome] = valor;
    },
  };
  return {
    contexto: new ExecutionContextHost(
      [req, res, () => undefined],
      RotasFalsas,
      RotasFalsas.prototype[rota],
    ),
    cabecalhos,
  };
}

async function chaveValida(k: Kit, escopos: EscopoChaveApi[]): Promise<string> {
  const criada = await k.casos.criarChave.executar({
    organizacaoId: ORGANIZACAO_ID,
    usuarioId: ADMIN_ID,
    nome: 'Integração',
    escopos,
  });
  return criada.chave;
}

describe('GuardaChaveApi (RF05 a RF10)', () => {
  const guarda = (k: Kit): GuardaChaveApi =>
    new GuardaChaveApi(new Reflector(), k.casos.autenticar, new IdentidadeRequisicao(k.logger));

  it('chave válida grava organização, criador e chave no contexto (ADR-003)', async () => {
    const k = kit();
    const chave = await chaveValida(k, ['CARTEIRA_LER']);
    const req = requisicao(`Bearer ${chave}`);
    const { contexto } = execucao(req, 'saldo');
    await expect(k.logger.runInContext(() => guarda(k).canActivate(contexto))).resolves.toBe(true);
    const gravado = obterContextoRequisicao(req);
    expect(gravado).toMatchObject({ organizacaoId: ORGANIZACAO_ID, usuarioId: ADMIN_ID });
    expect(autorDaChave(req)).toEqual({
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: ADMIN_ID,
      chaveApiId: gravado.chaveApiId,
      ip: '198.51.100.7',
      rastreio: 'req-guarda',
    });
  });

  it('escopo da rota vem do @EscoposChaveApi; sem ele, qualquer chave válida passa', async () => {
    const k = kit();
    const chave = await chaveValida(k, ['PEDIDOS_LER']);
    const negada = execucao(requisicao(`Bearer ${chave}`), 'saldo');
    await expect(
      k.logger.runInContext(() => guarda(k).canActivate(negada.contexto)),
    ).rejects.toMatchObject({
      codigo: 'API_ESCOPO_INSUFICIENTE',
    });
    const livre = execucao(requisicao(`Bearer ${chave}`), 'precos');
    await expect(k.logger.runInContext(() => guarda(k).canActivate(livre.contexto))).resolves.toBe(
      true,
    );
  });

  it('sem cabeçalho (só cookie) responde API_CHAVE_AUSENTE (RF12)', async () => {
    const k = kit();
    const { contexto, cabecalhos } = execucao(requisicao(undefined), 'precos');
    await expect(guarda(k).canActivate(contexto)).rejects.toMatchObject({
      codigo: 'API_CHAVE_AUSENTE',
    });
    expect(cabecalhos).toEqual({});
  });

  it('IP acima do limite de falhas recebe 429 com Retry-After', async () => {
    const k = kit();
    k.contador.falhas.set('198.51.100.7', 30);
    const { contexto, cabecalhos } = execucao(requisicao('Bearer qualquer'), 'precos');
    await expect(guarda(k).canActivate(contexto)).rejects.toMatchObject({
      codigo: 'LIMITE_REQUISICOES_EXCEDIDO',
    });
    expect(cabecalhos).toEqual({ 'Retry-After': '42' });
  });

  it('rota sem a guarda não tem autor (falha fechada)', () => {
    expect(() => autorDaChave(requisicao(undefined))).toThrow(ErroDominio);
  });
});

// ------------------------------------------------------------------- OpenAPI (RF29)

describe('documentação OpenAPI da spec 009', () => {
  it('acrescenta o esquema EventoWebhook e a verificação da assinatura na tag', () => {
    const documento: OpenAPIObject = {
      openapi: '3.0.0',
      info: { title: 't', version: '1' },
      paths: {},
      tags: [{ name: TAG_API_PUBLICA }, { name: 'pedidos' }],
    };
    complementarOpenApiIntegracoes(documento);
    expect(documento.components?.schemas?.['EventoWebhook']).toMatchObject({
      type: 'object',
      required: ['id', 'tipo', 'criadoEm', 'organizacaoId', 'dados'],
    });
    expect(documento.tags?.map((tag) => tag.name)).toEqual(['pedidos', TAG_API_PUBLICA]);
    expect(documento.tags?.[1]?.description).toContain(VERIFICACAO_ASSINATURA_WEBHOOK);
    expect(VERIFICACAO_ASSINATURA_WEBHOOK).toContain('HMAC-SHA256');
    expect(VERIFICACAO_ASSINATURA_WEBHOOK).toContain('5 minutos');

    const semTags: OpenAPIObject = {
      openapi: '3.0.0',
      info: { title: 't', version: '1' },
      paths: {},
    };
    complementarOpenApiIntegracoes(semTags);
    expect(semTags.tags).toHaveLength(1);
  });

  it('RespostasErro agrupa os códigos por status com o ProblemaDetalhado', () => {
    class Rotas {
      @RespostasErro(ERROS_AUTENTICACAO_CHAVE, 'API_CHAVE_INVALIDA', 'PEDIDO_NAO_ENCONTRADO')
      rota(): void {
        return undefined;
      }
    }
    const respostas = Reflect.getMetadata(
      METADADO_RESPOSTAS_SWAGGER,
      Rotas.prototype.rota,
    ) as Record<string, { description: string }>;
    expect(Object.keys(respostas).sort()).toEqual(['401', '403', '404', '429']);
    expect(respostas['401']?.description).toBe(
      'Problem Details com `codigo`: `API_CHAVE_AUSENTE`, `API_CHAVE_INVALIDA`.',
    );
  });
});
