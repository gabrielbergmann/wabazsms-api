import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { getQueueToken } from '@nestjs/bullmq';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Job, Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Response } from 'supertest';
import { EnviadorEmailFalso, tokenDoEmail } from '../../../test/falsos/enviador-email';
import { RoboFalso } from '../../../test/falsos/identidade';
import {
  RegistroChamadasMemoria,
  type RequisicaoRecebida,
  type RespostaFalsa,
  ServidorHttpFalso,
} from '../../../test/falsos/servidor-http-falso';
import { capturarLogs } from '../../../test/integracao/capturar-logs';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { http } from '../../../test/integracao/http';
import {
  type Agente,
  cadastrar,
  codigoTotp,
  corpo,
  liberarLimiteIp,
  navegador,
  passoAtual,
  sha256,
} from '../../../test/integracao/identidade';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { CIFRADOR, type Cifrador } from '../../compartilhado/aplicacao/cifrador.porta';
import { ENVIADOR_EMAIL } from '../../compartilhado/aplicacao/enviador-email.porta';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../compartilhado/infraestrutura/redis/redis.modulo';
import { AjustarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { VERIFICADOR_ROBO } from '../identidade/aplicacao/portas/verificador-robo.porta';
import { CriarPedidoCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import {
  type AtivacaoWabaPedido,
  PedidoCanceladoEvento,
  PedidoCodigoRecebidoEvento,
  PedidoConcluidoEvento,
  PedidoExpiradoEvento,
  PedidoNumeroObtidoEvento,
} from '../pedidos/dominio/pedidos.eventos';
import { FILA_PEDIDOS_CICLO } from '../pedidos/infraestrutura/filas/filas-pedidos';
import {
  AgendadorRotinasPedidos,
  CicloPedidosProcessador,
  ManutencaoPedidosProcessador,
} from '../pedidos/infraestrutura/filas/pedidos.processadores';
import { AtivarProvedorCasoDeUso } from '../provedores/aplicacao/casos-de-uso/ativar-provedor.caso-de-uso';
import { AtualizarOfertasCasoDeUso } from '../provedores/aplicacao/casos-de-uso/atualizar-ofertas.caso-de-uso';
import { ConfigurarProvedorCasoDeUso } from '../provedores/aplicacao/casos-de-uso/configurar-provedor.caso-de-uso';
import { ConsultarEstadoTentativaCasoDeUso } from '../provedores/aplicacao/casos-de-uso/consultar-estado-tentativa.caso-de-uso';
import {
  OPCOES_ADAPTADORES,
  type OpcoesAdaptadores,
} from '../provedores/infraestrutura/configuracao/registro-provedores';
import { FILA_PROVEDORES_CONSULTA } from '../provedores/infraestrutura/filas/filas-provedores';
import {
  AgendadorRotinasProvedores,
  ConsultaProvedoresProcessador,
  ManutencaoProvedoresProcessador,
  OfertasProvedoresProcessador,
  SaldoProvedoresProcessador,
} from '../provedores/infraestrutura/filas/provedores.processadores';
import {
  type BmConectada,
  ConectarBmsCasoDeUso,
} from './aplicacao/casos-de-uso/conectar-bms.caso-de-uso';
import { IniciarConexaoMetaCasoDeUso } from './aplicacao/casos-de-uso/iniciar-conexao-meta.caso-de-uso';
import { ListarWabasCasoDeUso } from './aplicacao/casos-de-uso/listar-wabas.caso-de-uso';
import { SincronizarBmCasoDeUso } from './aplicacao/casos-de-uso/sincronizar-bm.caso-de-uso';
import { contextoPin, contextoToken } from './aplicacao/casos-de-uso/visoes-meta';
import { OPCOES_META, type OpcoesMeta } from './aplicacao/opcoes-meta';
import { META_GRAPH } from './aplicacao/portas/meta-graph.porta';
import { ASSINATURA_WEBHOOK_META } from './aplicacao/portas/webhook-meta.porta';
import {
  EVENTO_PEDIDO_CANCELADO,
  EVENTO_PEDIDO_CODIGO_RECEBIDO,
  EVENTO_PEDIDO_CONCLUIDO,
  EVENTO_PEDIDO_EXPIRADO,
  EVENTO_PEDIDO_NUMERO_OBTIDO,
} from './infraestrutura/eventos/ouvintes-pedidos';
import {
  FILA_META_ATIVACAO,
  FILA_META_SINCRONIZACAO,
  FILA_META_WEBHOOKS,
} from './infraestrutura/filas/filas-meta';
import {
  AgendadorRotinasMeta,
  AtivacaoMetaProcessador,
  SincronizacaoMetaProcessador,
  WebhooksMetaProcessador,
} from './infraestrutura/filas/meta.processadores';
import { MetaGraphAdaptador } from './infraestrutura/graph/meta-graph.adaptador';
import { AssinaturaWebhookMetaCripto } from './infraestrutura/seguranca/assinatura-webhook-meta.cripto';

// Credenciais SÓ de teste (inventadas): nunca chamam a Meta. O servidor falso faz o papel da
// Graph API numa porta aleatória de 127.0.0.1.
const APP_ID = '1234567890123';
const APP_SECRET = 'segredo-do-app-meta-de-teste-nao-real';
const CONFIG_ID = '9876543210987';
const TOKEN_VERIFICACAO = 'token-verificacao-webhook-teste-16+';
const GRAPH_VERSAO = 'v27.0';
const URL_RETORNO = 'http://localhost:5173/integracoes/contas-meta';

const META_BM = '1234567890';
const META_WABA = '108374920556231';
const OUTRA_META_BM = '5550001112';
const OUTRA_META_WABA = '208374920556232';
const META_NUMERO = '1098765432';

/** Token que o servidor falso devolve na troca de cada `code` (texto fácil de procurar). */
const tokenDo = (codigo: string): string => `EAAG-token-de-teste-${codigo}-nao-real`;
const provaDo = (token: string): string =>
  createHmac('sha256', APP_SECRET).update(token).digest('hex');

/**
 * Os módulos leem o ambiente na importação (sem credenciais da Meta no teste: integração
 * desativada). Como nos outros testes de integração, trocamos os providers que dependem das
 * variáveis `META_*`: as opções, o adaptador da Graph API (com `urlBase` apontando para o
 * servidor falso, o mesmo efeito de `META_GRAPH_URL_BASE`) e o validador de assinatura.
 */
const OPCOES_META_TESTE: OpcoesMeta = {
  habilitado: true,
  tokenVerificacaoWebhook: TOKEN_VERIFICACAO,
  sincronizacaoIntervaloMinimoMs: 60_000,
  ativacaoTentativas: 5,
  ativacaoPrazoMaximoMs: 86_400_000,
};

/** Simulado da spec 005 com o código liberado na hora (o teste decide quando consultar). */
const OPCOES_ADAPTADORES_TESTE: OpcoesAdaptadores = {
  tempos: { timeoutMs: 2000, compraTimeoutMs: 300 },
  simulado: { atrasoCodigoSegundos: 0, comportamento: 'ENTREGA', custoCentavos: 300n },
};

type RespostaGraph = RespostaFalsa | ((requisicao: RequisicaoRecebida) => RespostaFalsa);

/** `METODO /caminho` sem a versão (`GET /108374920556231`, `POST /123/register`). */
function chaveGraph(requisicao: Pick<RequisicaoRecebida, 'metodo' | 'caminho'>): string {
  const prefixo = `/${GRAPH_VERSAO}`;
  const caminho = requisicao.caminho.startsWith(prefixo)
    ? requisicao.caminho.slice(prefixo.length)
    : requisicao.caminho;
  return `${requisicao.metodo} ${caminho}`;
}

function objeto(valor: unknown): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null) throw new Error('esperava objeto');
  return valor as Record<string, unknown>;
}

function texto(valor: unknown): string {
  if (typeof valor !== 'string') throw new Error('esperava texto');
  return valor;
}

/** Graph API falsa: responde por `METODO /caminho`; o resto é 404 com envelope de erro. */
class GraphFalsa {
  readonly servidor = new ServidorHttpFalso();
  private readonly respostas = new Map<string, RespostaGraph>();

  constructor() {
    this.servidor.rota = (requisicao): RespostaFalsa => {
      const resposta = this.respostas.get(chaveGraph(requisicao));
      if (resposta === undefined) {
        return { status: 404, corpo: { error: { code: 100, message: 'sem rota no falso' } } };
      }
      return typeof resposta === 'function' ? resposta(requisicao) : resposta;
    };
  }

  responder(chave: string, resposta: RespostaGraph): void {
    this.respostas.set(chave, resposta);
  }

  chamadas(chave: string): RequisicaoRecebida[] {
    return this.servidor.recebidas.filter((requisicao) => chaveGraph(requisicao) === chave);
  }

  /** Corpo JSON da última chamada da chave. */
  corpoDe(chave: string): Record<string, unknown> {
    const ultima = this.chamadas(chave).at(-1);
    if (ultima === undefined) throw new Error(`nenhuma chamada ${chave}`);
    return objeto(JSON.parse(ultima.corpo));
  }

  limpar(): void {
    this.respostas.clear();
    this.servidor.recebidas.length = 0;
  }
}

interface Conta {
  agente: Agente;
  usuarioId: string;
  /** Organização criada no cadastro (a pessoa é Admin nela). */
  organizacaoId: string;
}

interface Organizacao {
  organizacaoId: string;
  usuarioId: string;
}

/**
 * Integração com a Meta (spec 007) ponta a ponta contra PostgreSQL e Redis reais, a Graph API
 * FALSA (`node:http` local) e o provedor Simulado da 005: conexão e reautorização da BM,
 * sincronização, permissões, desconexão, validação da ativação na criação do pedido, a
 * ativação inteira pelas filas e o webhook. Nunca chama a Meta nem provedor real. Escrito sem
 * Docker disponível: roda com `pnpm test:integration`.
 */
describe('meta (integração com PostgreSQL, Redis e Graph API falsa)', () => {
  const graph = new GraphFalsa();
  const registroGraph = new RegistroChamadasMemoria();
  const emails = new EnviadorEmailFalso();
  const logs = capturarLogs();
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;
  let filaSincronizacao: Queue;
  let filaAtivacao: Queue;
  let filaWebhooks: Queue;
  let filas: Queue[];

  const caso = <T>(tipo: new (...args: never[]) => T): T => app.get(tipo);

  beforeAll(async () => {
    const url = await graph.servidor.iniciar();
    app = await criarAplicacao(
      [],
      [
        logs.substituicao,
        { provide: VERIFICADOR_ROBO, useValue: new RoboFalso() },
        { provide: ENVIADOR_EMAIL, useValue: emails },
        { provide: OPCOES_META, useValue: OPCOES_META_TESTE },
        {
          provide: META_GRAPH,
          useValue: new MetaGraphAdaptador(
            {
              urlBase: url,
              versao: GRAPH_VERSAO,
              appId: APP_ID,
              appSecret: APP_SECRET,
              configId: CONFIG_ID,
              urlRetorno: URL_RETORNO,
              timeoutMs: 2000,
            },
            registroGraph,
          ),
        },
        { provide: ASSINATURA_WEBHOOK_META, useValue: new AssinaturaWebhookMetaCripto(APP_SECRET) },
        { provide: OPCOES_ADAPTADORES, useValue: OPCOES_ADAPTADORES_TESTE },
        // As rotinas periódicas são chamadas pelo teste, não pelo Job Scheduler.
        { provide: AgendadorRotinasMeta, useValue: {} },
        { provide: AgendadorRotinasPedidos, useValue: {} },
        { provide: AgendadorRotinasProvedores, useValue: {} },
      ],
    );
    // Workers parados: os jobs ficam na fila para o teste conferir e executar à mão. O worker
    // de e-mail continua rodando (cadastro e confirmação pela API).
    for (const processador of [
      SincronizacaoMetaProcessador,
      AtivacaoMetaProcessador,
      WebhooksMetaProcessador,
      ConsultaProvedoresProcessador,
      OfertasProvedoresProcessador,
      SaldoProvedoresProcessador,
      ManutencaoProvedoresProcessador,
      CicloPedidosProcessador,
      ManutencaoPedidosProcessador,
    ]) {
      await pararWorker(app.get(processador));
    }
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
    filaSincronizacao = app.get<Queue>(getQueueToken(FILA_META_SINCRONIZACAO));
    filaAtivacao = app.get<Queue>(getQueueToken(FILA_META_ATIVACAO));
    filaWebhooks = app.get<Queue>(getQueueToken(FILA_META_WEBHOOKS));
    filas = [
      filaSincronizacao,
      filaAtivacao,
      filaWebhooks,
      app.get<Queue>(getQueueToken(FILA_PROVEDORES_CONSULTA)),
      app.get<Queue>(getQueueToken(FILA_PEDIDOS_CICLO)),
    ];
  });

  afterAll(async () => {
    await app.close();
    await graph.servidor.parar();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    for (const fila of filas) await fila.obliterate({ force: true });
    const chaves = [
      ...(await redis.keys('limite:*')),
      ...(await redis.keys('meta-webhook:*')),
      ...(await redis.keys('meta-conexao:*')),
      ...(await redis.keys('provedores:*')),
      ...(await redis.keys('simulado:*')),
    ];
    if (chaves.length > 0) await redis.del(...chaves);
    graph.limpar();
    registroGraph.linhas.length = 0;
    emails.mensagens.length = 0;
    logs.linhas.length = 0;
  });

  // ---------------------------------------------------------------------------------------
  // Contas e organizações

  /** Cadastro pela API, confirmação do e-mail e organização inicial (fluxo da 002/003). */
  async function criarConta(email: string, nome: string): Promise<Conta> {
    await liberarLimiteIp(redis);
    const agente = navegador(app);
    const cadastro = await cadastrar(agente, { email, nome });
    expect(cadastro.status).toBe(201);
    const [mensagem] = await emails.esperar(email, 'confirmacao_email');
    const confirmacao = await agente
      .post('/v1/autenticacao/email/confirmar')
      .send({ token: tokenDoEmail(mensagem) });
    expect(confirmacao.status).toBe(200);
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    const membro = await prisma.membro.findFirstOrThrow({ where: { usuarioId: usuario.id } });
    return { agente, usuarioId: usuario.id, organizacaoId: membro.organizacaoId };
  }

  /** `meta:gerenciar` exige a 2FA (catálogo da 003). */
  async function ativarDoisFatores(conta: Conta): Promise<void> {
    const configuracao = await conta.agente.post('/v1/conta/dois-fatores/configuracao');
    expect(configuracao.status).toBe(200);
    const segredo = texto(corpo(configuracao)['segredoBase32']);
    const ativacao = await conta.agente
      .post('/v1/conta/dois-fatores/ativar')
      .send({ codigo: codigoTotp(segredo, passoAtual()) });
    expect(ativacao.status).toBe(200);
  }

  /** Membro gravado direto no banco e organização ativa trocada pela API. */
  async function entrarNaEquipe(
    conta: Conta,
    organizacaoId: string,
    perfil: 'ADMIN' | 'OPERADOR' | 'FINANCEIRO',
  ): Promise<void> {
    const agora = new Date();
    await prisma.membro.create({
      data: {
        id: randomUUID(),
        organizacaoId,
        usuarioId: conta.usuarioId,
        perfil,
        status: 'ATIVO',
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    const troca = await conta.agente.put('/v1/sessao/organizacao-ativa').send({ organizacaoId });
    expect(troca.status).toBe(200);
  }

  /** Admin com 2FA e Operador na organização do Admin. */
  async function montarEquipe(): Promise<{ admin: Conta; operador: Conta }> {
    const admin = await criarConta('admin@exemplo.com.br', 'Admin Teste');
    await ativarDoisFatores(admin);
    const operador = await criarConta('operador@exemplo.com.br', 'Operador Teste');
    await entrarNaEquipe(operador, admin.organizacaoId, 'OPERADOR');
    return { admin, operador };
  }

  /** Organização e Admin gravados direto no banco (casos de uso chamados sem HTTP). */
  async function semearOrganizacao(nome: string): Promise<Organizacao> {
    const agora = new Date();
    const usuarioId = randomUUID();
    const organizacaoId = randomUUID();
    await prisma.usuario.create({
      data: {
        id: usuarioId,
        nome: `Admin ${nome}`,
        email: `admin-${usuarioId}@exemplo.com.br`,
        status: 'ATIVO',
        emailConfirmadoEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.organizacao.create({
      data: {
        id: organizacaoId,
        nome,
        documentoTipo: 'CNPJ',
        documentoNumero: '11444777000161',
        emailContato: 'contato@exemplo.com.br',
        status: 'ATIVA',
        criadaPorUsuarioId: usuarioId,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.membro.create({
      data: {
        id: randomUUID(),
        organizacaoId,
        usuarioId,
        perfil: 'ADMIN',
        status: 'ATIVO',
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    return { organizacaoId, usuarioId };
  }

  // ---------------------------------------------------------------------------------------
  // Graph API falsa

  /** Troca do `code`, leitura e assinatura de webhooks da WABA (RF03a, RF07). */
  function responderConexao(metaWabaId: string, saude = 'AVAILABLE'): void {
    graph.responder('GET /oauth/access_token', (requisicao) => {
      // Segunda chamada do login: o token de longa duração.
      const curto = requisicao.consulta.get('fb_exchange_token');
      if (curto !== null) return { corpo: { access_token: curto } };
      const codigo = requisicao.consulta.get('code') ?? '';
      if (codigo === 'codigo-vencido') {
        return {
          status: 400,
          corpo: { error: { code: 100, error_subcode: 36007, message: 'code expired' } },
        };
      }
      return { corpo: { access_token: tokenDo(codigo), token_type: 'bearer' } };
    });
    graph.responder(`GET /${metaWabaId}`, { corpo: contaGraph(metaWabaId, saude) });
    graph.responder(`POST /${metaWabaId}/subscribed_apps`, { corpo: { success: true } });
    graph.responder(`DELETE /${metaWabaId}/subscribed_apps`, { corpo: { success: true } });
    saudes.set(metaWabaId, saude);
  }

  const saudes = new Map<string, string>();

  function contaGraph(metaWabaId: string, saude: string): Record<string, unknown> {
    return {
      id: metaWabaId,
      name: 'Atlas · Atendimento',
      health_status: {
        can_send_message: saude,
        entities: [
          {
            entity_type: 'WABA',
            can_send_message: saude,
            ...(saude === 'BLOCKED'
              ? {
                  errors: [
                    {
                      error_code: 999001,
                      error_description: 'Motivo fictício.',
                      possible_solution: 'Solução fictícia.',
                    },
                  ],
                }
              : {}),
          },
        ],
      },
      whatsapp_business_manager_messaging_limit: 'TIER_2K',
    };
  }

  /** O que a pessoa marcou na tela da Meta: BMs, WABAs e de quem é cada WABA. */
  function marcarNaMeta(contasPorBm: Record<string, string[]>, contasDeFora: string[] = []): void {
    graph.responder('GET /debug_token', {
      corpo: {
        data: {
          app_id: APP_ID,
          is_valid: true,
          expires_at: 1800000000,
          scopes: ['business_management', 'whatsapp_business_management'],
          granular_scopes: [
            { scope: 'business_management', target_ids: Object.keys(contasPorBm) },
            {
              scope: 'whatsapp_business_management',
              target_ids: [...Object.values(contasPorBm).flat(), ...contasDeFora],
            },
          ],
        },
      },
    });
    for (const [metaBmId, contas] of Object.entries(contasPorBm)) {
      graph.responder(`GET /${metaBmId}/owned_whatsapp_business_accounts`, {
        corpo: { data: contas.map((id) => contaGraph(id, saudes.get(id) ?? 'AVAILABLE')) },
      });
      graph.responder(`GET /${metaBmId}/client_whatsapp_business_accounts`, {
        corpo: { data: [] },
      });
    }
  }

  /** BM e números da WABA para a sincronização (RF07). */
  function responderSincronizacao(
    metaBmId: string,
    metaWabaId: string,
    numeros: Record<string, unknown>[],
  ): void {
    graph.responder(`GET /${metaBmId}`, {
      corpo: { id: metaBmId, name: 'Atlas', whatsapp_business_manager_messaging_limit: 'TIER_10K' },
    });
    graph.responder(`GET /${metaWabaId}/phone_numbers`, { corpo: { data: numeros } });
  }

  /** Adicionar número, pedir, confirmar código e registrar (RF16, RF17). */
  function responderAtivacao(metaWabaId: string): void {
    graph.responder(`POST /${metaWabaId}/phone_numbers`, { corpo: { id: META_NUMERO } });
    for (const etapa of ['request_code', 'verify_code', 'register']) {
      graph.responder(`POST /${META_NUMERO}/${etapa}`, { corpo: { success: true } });
    }
  }

  // ---------------------------------------------------------------------------------------
  // Meta, pedidos e filas

  /** Começa o login pela API e devolve o `state` que está na URL. */
  async function iniciarPelaApi(conta: Conta): Promise<string> {
    const inicio = await conta.agente.post('/v1/meta/conexoes/inicio').send();
    expect(inicio.status).toBe(201);
    return new URL(texto(corpo(inicio)['url'])).searchParams.get('state') ?? '';
  }

  async function conectarPelaApi(
    conta: Conta,
    codigo: string,
    contasPorBm: Record<string, string[]> = { [META_BM]: [META_WABA] },
  ): Promise<Response> {
    marcarNaMeta(contasPorBm);
    const estado = await iniciarPelaApi(conta);
    return conta.agente.post('/v1/meta/conexoes').send({ codigo, estado });
  }

  async function conectarDireto(
    organizacao: Organizacao,
    codigo: string,
    metaBmId: string,
    metaWabaId: string,
  ): Promise<BmConectada> {
    marcarNaMeta({ [metaBmId]: [metaWabaId] });
    const ator = { organizacaoId: organizacao.organizacaoId, usuarioId: organizacao.usuarioId };
    const { url } = await caso(IniciarConexaoMetaCasoDeUso).executar(ator);
    const resultado = await caso(ConectarBmsCasoDeUso).executar({
      ...ator,
      codigo,
      estado: new URL(url).searchParams.get('state') ?? '',
    });
    const [conexao] = resultado.conexoes;
    if (conexao === undefined) throw new Error('nenhuma BM conectada');
    return conexao;
  }

  /** Simulado ativo com oferta em cache e preço do Bronze (spec 005 e 006). */
  async function prepararCompras(usuarioId: string): Promise<void> {
    await caso(ConfigurarProvedorCasoDeUso).executar({
      codigo: 'SIMULADO',
      configuracao: {},
      ator: {},
    });
    await caso(AtivarProvedorCasoDeUso).executar({ codigo: 'SIMULADO', ator: {} });
    await caso(AtualizarOfertasCasoDeUso).executar();
    await caso(DefinirPrecoNivelCasoDeUso).executar({
      nivel: 'BRONZE',
      precoCentavos: 900,
      usuarioId,
    });
  }

  async function darSaldo(organizacaoId: string): Promise<void> {
    await caso(AjustarSaldoCasoDeUso).executar({
      organizacaoId,
      valor: Dinheiro.deCentavos(100_000n),
      motivo: 'Saldo de teste',
      autor: { tipo: 'SISTEMA', id: null },
      ajusteId: randomUUID(),
    });
  }

  function criarPedido(organizacao: Organizacao, ativacaoWaba: AtivacaoWabaPedido) {
    return caso(CriarPedidoCasoDeUso).executar({
      organizacaoId: organizacao.organizacaoId,
      usuarioId: organizacao.usuarioId,
      chaveApiId: null,
      nivel: 'BRONZE',
      aceiteVendaConcluida: true,
      ativacaoWaba,
    });
  }

  async function wabaDe(organizacaoId: string, metaWabaId: string) {
    return prisma.wabaMeta.findUniqueOrThrow({
      where: { organizacaoId_metaWabaId: { organizacaoId, metaWabaId } },
    });
  }

  /** Nenhum pedido, reserva nem ativação gravados para a organização (RF15). */
  async function esperarSemReserva(organizacaoId: string): Promise<void> {
    expect(await prisma.pedido.count({ where: { organizacaoId } })).toBe(0);
    expect(await prisma.ativacaoWaba.count({ where: { organizacaoId } })).toBe(0);
    expect(await prisma.lancamento.count({ where: { organizacaoId, tipo: 'RESERVA' } })).toBe(0);
    const saldo = await caso(ConsultarSaldoCasoDeUso).executar({ organizacaoId });
    expect(saldo.saldoReservado.centavos).toBe(0n);
    expect(saldo.saldoDisponivel.centavos).toBe(100_000n);
  }

  async function esperarAte(condicao: () => Promise<boolean>, tempoLimiteMs = 10_000) {
    const limite = Date.now() + tempoLimiteMs;
    while (Date.now() < limite) {
      if (await condicao()) return;
      await new Promise((resolver) => setTimeout(resolver, 25));
    }
    throw new Error('condição não atingida no tempo limite');
  }

  async function jobsAtivacao(): Promise<Job[]> {
    return filaAtivacao.getJobs(['waiting', 'delayed'], 0, -1);
  }

  /**
   * Executa à mão os jobs da fila `meta-ativacao` (worker pausado) até ela esvaziar. Cada job
   * sai da fila antes de rodar: os jobs têm `jobId` por etapa e o worker de verdade os apaga
   * ao terminar (`removeOnComplete`); sem isso o próximo evento da mesma etapa seria
   * deduplicado pelo BullMQ.
   */
  async function processarAtivacoes(): Promise<string[]> {
    const processador = app.get(AtivacaoMetaProcessador);
    const resultados: string[] = [];
    for (let rodada = 0; rodada < 10; rodada += 1) {
      const jobs = await jobsAtivacao();
      if (jobs.length === 0) return resultados;
      for (const job of jobs) {
        await job.remove();
        resultados.push(await processador.process(job));
      }
    }
    throw new Error(`fila de ativação não esvaziou: ${resultados.join(', ')}`);
  }

  /** Executa à mão o job `sincronizar-bm-<bmId>` enfileirado pela conexão. */
  async function processarSincronizacao(bmId: string): Promise<string> {
    const job = await filaSincronizacao.getJob(`sincronizar-bm-${bmId}`);
    if (job === undefined) throw new Error(`sem job de sincronização da BM ${bmId}`);
    await job.remove();
    return app.get(SincronizacaoMetaProcessador).process(job);
  }

  function numeroGraph(id: string, exibicao: string): Record<string, unknown> {
    return {
      id,
      display_phone_number: exibicao,
      verified_name: 'Atlas Atendimento',
      name_status: 'APPROVED',
      new_name_status: 'NONE',
      code_verification_status: 'VERIFIED',
      status: 'CONNECTED',
      quality_rating: 'GREEN',
      platform_type: 'CLOUD_API',
      throughput: { level: 'STANDARD' },
      health_status: { can_send_message: 'AVAILABLE' },
      whatsapp_business_manager_messaging_limit: 'TIER_1K',
    };
  }

  // ---------------------------------------------------------------------------------------

  it('contrato dos eventos: os nomes repetidos no ouvinte batem com os da 006', () => {
    expect(EVENTO_PEDIDO_NUMERO_OBTIDO).toBe(PedidoNumeroObtidoEvento.NOME);
    expect(EVENTO_PEDIDO_CODIGO_RECEBIDO).toBe(PedidoCodigoRecebidoEvento.NOME);
    expect(EVENTO_PEDIDO_CANCELADO).toBe(PedidoCanceladoEvento.NOME);
    expect(EVENTO_PEDIDO_EXPIRADO).toBe(PedidoExpiradoEvento.NOME);
    expect(EVENTO_PEDIDO_CONCLUIDO).toBe(PedidoConcluidoEvento.NOME);
  });

  it('RF01, RF03 a RF06, RF10: conexão, código inválido, reautorização e leitura por perfil', async () => {
    const { admin, operador } = await montarEquipe();
    const financeiro = await criarConta('financeiro@exemplo.com.br', 'Financeiro Teste');
    await entrarNaEquipe(financeiro, admin.organizacaoId, 'FINANCEIRO');
    responderConexao(META_WABA);

    const configuracao = await admin.agente.get('/v1/meta/configuracao');
    expect(configuracao.status).toBe(200);
    expect(corpo(configuracao)).toEqual({ habilitado: true });

    // RF04: `state` que a API não criou.
    const semInicio = await admin.agente
      .post('/v1/meta/conexoes')
      .send({ codigo: 'codigo-1', estado: 'inventado' });
    expect(semInicio.status).toBe(422);
    expect(corpo(semInicio)).toMatchObject({ codigo: 'META_CONEXAO_EXPIRADA' });
    expect(graph.servidor.recebidas).toHaveLength(0);

    // RF04: a Meta recusa a troca do code: 422 e nada gravado.
    const recusada = await conectarPelaApi(admin, 'codigo-vencido');
    expect(recusada.status).toBe(422);
    expect(corpo(recusada)).toMatchObject({ codigo: 'META_CODIGO_INVALIDO' });
    expect(await prisma.bmMeta.count()).toBe(0);
    expect(await prisma.wabaMeta.count()).toBe(0);

    // RF03a: troca o code, lê as BMs e WABAs marcadas, grava e enfileira a sincronização.
    const primeiroToken = tokenDo('codigo-1');
    const conexao = await conectarPelaApi(admin, 'codigo-1');
    expect(conexao.status).toBe(201);
    const resposta = corpo(conexao);
    expect(resposta).toMatchObject({
      contasIgnoradas: 0,
      conexoes: [
        {
          reautorizada: false,
          contasLidas: true,
          bm: { metaBmId: META_BM, status: 'CONECTADA' },
          wabas: [
            {
              metaWabaId: META_WABA,
              saude: 'AVAILABLE',
              situacaoConta: 'NORMAL',
              limiteMensagens: 'TIER_2K',
              disponivelParaAtivacao: true,
            },
          ],
        },
      ],
    });
    const troca = graph.chamadas('GET /oauth/access_token').at(-2);
    expect(troca?.consulta.get('client_id')).toBe(APP_ID);
    expect(troca?.consulta.get('redirect_uri')).toBe(URL_RETORNO);
    expect(troca?.consulta.get('code')).toBe('codigo-1');
    const [leitura] = graph.chamadas(`GET /${META_BM}/owned_whatsapp_business_accounts`);
    expect(leitura?.cabecalhos.authorization).toBe(`Bearer ${primeiroToken}`);
    expect(leitura?.consulta.get('appsecret_proof')).toBe(provaDo(primeiroToken));

    const bm = await prisma.bmMeta.findFirstOrThrow({
      where: { organizacaoId: admin.organizacaoId },
    });
    expect(bm).toMatchObject({ metaBmId: META_BM, status: 'CONECTADA' });
    expect(bm.tokenCifrado).not.toContain(primeiroToken);
    expect(bm.tokenCifrado).not.toContain('EAAG');
    expect(app.get<Cifrador>(CIFRADOR).decifrar(bm.tokenCifrado, contextoToken(bm.id))).toBe(
      primeiroToken,
    );
    const waba = await wabaDe(admin.organizacaoId, META_WABA);
    expect(waba.bmId).toBe(bm.id);
    expect(waba.webhooksAssinadosEm).toBeNull();
    expect(await filaSincronizacao.getJob(`sincronizar-bm-${bm.id}`)).toBeDefined();

    // RF05: novo login na mesma BM substitui o token e volta a CONECTADA.
    await prisma.bmMeta.update({
      where: { id: bm.id },
      data: { status: 'EXIGE_REAUTORIZACAO', motivoReautorizacao: 'TOKEN_INVALIDO' },
    });
    const segundoToken = tokenDo('codigo-2');
    const reconexao = await conectarPelaApi(admin, 'codigo-2');
    expect(reconexao.status).toBe(201);
    expect(corpo(reconexao)).toMatchObject({ conexoes: [{ reautorizada: true }] });
    const reautorizada = await prisma.bmMeta.findUniqueOrThrow({ where: { id: bm.id } });
    expect(reautorizada).toMatchObject({ status: 'CONECTADA', motivoReautorizacao: null });
    expect(reautorizada.reautorizadaEm).not.toBeNull();
    expect(reautorizada.tokenCifrado).not.toBe(bm.tokenCifrado);
    expect(
      app.get<Cifrador>(CIFRADOR).decifrar(reautorizada.tokenCifrado, contextoToken(bm.id)),
    ).toBe(segundoToken);
    expect(await prisma.bmMeta.count()).toBe(1);
    expect(await prisma.wabaMeta.count()).toBe(1);
    const auditoria = await prisma.auditoria.findMany({
      where: { recursoTipo: 'meta_bm', recursoId: bm.id },
      orderBy: { ocorridoEm: 'asc' },
    });
    expect(auditoria.map((linha) => linha.acao)).toEqual([
      'meta.bm_conectada',
      'meta.bm_reautorizada',
    ]);

    // RF10: Operador lê; Financeiro não; BM de outra organização responde 404.
    const outra = await semearOrganizacao('Outra Loja');
    responderConexao(OUTRA_META_WABA);
    const conexaoOutra = await conectarDireto(
      outra,
      'codigo-outra',
      OUTRA_META_BM,
      OUTRA_META_WABA,
    );
    const lista = await operador.agente.get('/v1/meta/bms');
    expect(lista.status).toBe(200);
    const itens = corpo(lista)['itens'];
    expect(Array.isArray(itens) ? itens.map((item) => objeto(item)['id']) : null).toEqual([bm.id]);
    const detalhe = await operador.agente.get(`/v1/meta/bms/${bm.id}`);
    expect(detalhe.status).toBe(200);
    expect(corpo(detalhe)['wabas']).toHaveLength(1);
    const negado = await financeiro.agente.get('/v1/meta/bms');
    expect(negado.status).toBe(403);
    expect(corpo(negado)).toMatchObject({ codigo: 'ACESSO_NEGADO' });
    const alheia = await operador.agente.get(`/v1/meta/bms/${conexaoOutra.bm.id}`);
    expect(alheia.status).toBe(404);
    expect(corpo(alheia)).toMatchObject({ codigo: 'META_BM_NAO_ENCONTRADA' });

    // RF06: token, segredo e appsecret_proof fora das respostas, da auditoria e dos logs.
    const segredos = [
      primeiroToken,
      segundoToken,
      tokenDo('codigo-outra'),
      APP_SECRET,
      provaDo(primeiroToken),
      provaDo(segundoToken),
    ];
    const textos = [
      conexao.text,
      reconexao.text,
      recusada.text,
      lista.text,
      detalhe.text,
      configuracao.text,
      JSON.stringify(auditoria),
      registroGraph.texto(),
      logs.linhas.join(''),
    ];
    for (const segredo of segredos) {
      for (const conteudo of textos) expect(conteudo).not.toContain(segredo);
    }
  });

  it('RF07, RF09: a sincronização grava os números da Meta e apaga o ausente', async () => {
    const organizacao = await semearOrganizacao('Loja Exemplo');
    responderConexao(META_WABA);
    const { bm } = await conectarDireto(organizacao, 'codigo-1', META_BM, META_WABA);
    const waba = await wabaDe(organizacao.organizacaoId, META_WABA);
    const agora = new Date();
    const numeroLocal = (metaNumeroId: string, exibicao: string, qualidade: string) => ({
      id: randomUUID(),
      organizacaoId: organizacao.organizacaoId,
      wabaId: waba.id,
      metaNumeroId,
      numeroExibicao: exibicao,
      qualidade,
      sincronizadoEm: agora,
    });
    const existente = numeroLocal('7001', '+55 11 98842-7301', 'RED');
    await prisma.numeroWabaMeta.create({ data: existente });
    await prisma.numeroWabaMeta.create({ data: numeroLocal('7999', '+55 11 90000-0000', 'GREEN') });

    responderSincronizacao(META_BM, META_WABA, [
      numeroGraph('7001', '+55 11 98842-7301'),
      numeroGraph('7002', '+55 11 98842-7302'),
    ]);
    graph.servidor.recebidas.length = 0;
    expect(await processarSincronizacao(bm.id)).toBe('SINCRONIZADA');

    // RNF05: uma chamada por recurso, as três da busca por WABAs novas e a assinatura dos webhooks.
    expect(graph.servidor.recebidas.map(chaveGraph).sort()).toEqual(
      [
        'GET /debug_token',
        `GET /${META_BM}/client_whatsapp_business_accounts`,
        `GET /${META_BM}/owned_whatsapp_business_accounts`,
        `GET /${META_BM}`,
        `GET /${META_WABA}`,
        `GET /${META_WABA}/phone_numbers`,
        `POST /${META_WABA}/subscribed_apps`,
      ].sort(),
    );
    const numeros = await prisma.numeroWabaMeta.findMany({
      where: { wabaId: waba.id },
      orderBy: { metaNumeroId: 'asc' },
    });
    expect(numeros.map((numero) => numero.metaNumeroId)).toEqual(['7001', '7002']);
    expect(numeros[0]).toMatchObject({
      id: existente.id,
      numeroExibicao: '+55 11 98842-7301',
      nomeVerificado: 'Atlas Atendimento',
      statusNome: 'APPROVED',
      statusVerificacao: 'VERIFIED',
      status: 'CONNECTED',
      qualidade: 'GREEN',
      plataforma: 'CLOUD_API',
      vazao: 'STANDARD',
      saude: 'AVAILABLE',
      limiteMensagens: 'TIER_1K',
    });
    expect(numeros[0]?.sincronizadoEm.getTime()).toBeGreaterThan(agora.getTime() - 1);
    expect(await prisma.bmMeta.findUniqueOrThrow({ where: { id: bm.id } })).toMatchObject({
      nome: 'Atlas',
      limiteMensagens: 'TIER_10K',
      sincronizacaoSolicitadaEm: null,
      erroSincronizacao: null,
    });
    expect(
      (await prisma.bmMeta.findUniqueOrThrow({ where: { id: bm.id } })).ultimaSincronizacaoEm,
    ).not.toBeNull();
    const sincronizada = await wabaDe(organizacao.organizacaoId, META_WABA);
    expect(sincronizada.sincronizadaEm).not.toBeNull();
    expect(sincronizada.webhooksAssinadosEm).not.toBeNull();
  });

  it('RF07a: WABA criada depois da conexão entra na sincronização', async () => {
    const organizacao = await semearOrganizacao('Loja Exemplo');
    responderConexao(META_WABA);
    const { bm } = await conectarDireto(organizacao, 'codigo-1', META_BM, META_WABA);
    const nova = '9900990099';
    marcarNaMeta({ [META_BM]: [META_WABA, nova] });
    responderSincronizacao(META_BM, META_WABA, []);
    graph.responder(`GET /${nova}`, { corpo: contaGraph(nova, 'AVAILABLE') });
    graph.responder(`GET /${nova}/phone_numbers`, { corpo: { data: [] } });
    graph.responder(`POST /${nova}/subscribed_apps`, { corpo: { success: true } });

    expect(await processarSincronizacao(bm.id)).toBe('SINCRONIZADA');
    const gravada = await wabaDe(organizacao.organizacaoId, nova);
    expect(gravada).toMatchObject({ bmId: bm.id, situacaoConta: 'NORMAL' });
    expect(gravada.sincronizadaEm).not.toBeNull();
  });

  it('RF03c, RF05: várias BMs num login; a escolha nova substitui a anterior', async () => {
    const { admin } = await montarEquipe();
    const contasDaOrganizacao = async (): Promise<string[]> =>
      (
        await prisma.wabaMeta.findMany({
          where: { organizacaoId: admin.organizacaoId },
          orderBy: { metaWabaId: 'asc' },
        })
      ).map((conta) => conta.metaWabaId);
    responderConexao(META_WABA);
    responderConexao(OUTRA_META_WABA);

    marcarNaMeta({ [META_BM]: [META_WABA, OUTRA_META_WABA], [OUTRA_META_BM]: [] }, ['999']);
    const estado = await iniciarPelaApi(admin);
    // RF03: o `state` fica só em resumo no Redis, com validade.
    const [chaveEstado = ''] = await redis.keys('meta-conexao:*');
    expect(chaveEstado).not.toContain(estado);
    expect(await redis.ttl(chaveEstado)).toBeGreaterThan(590);
    const envio = { codigo: 'codigo-1', estado };
    const primeira = await admin.agente.post('/v1/meta/conexoes').send(envio);
    expect(primeira.status).toBe(201);
    expect(corpo(primeira)).toMatchObject({
      contasIgnoradas: 1,
      conexoes: [{ bm: { metaBmId: META_BM } }, { bm: { metaBmId: OUTRA_META_BM }, wabas: [] }],
    });
    expect(await prisma.bmMeta.count()).toBe(2);
    expect(await contasDaOrganizacao()).toEqual([META_WABA, OUTRA_META_WABA]);

    // O `state` já foi usado.
    const repetida = await admin.agente.post('/v1/meta/conexoes').send(envio);
    expect(corpo(repetida)).toMatchObject({ codigo: 'META_CONEXAO_EXPIRADA' });

    expect((await conectarPelaApi(admin, 'codigo-2')).status).toBe(201);
    expect(await contasDaOrganizacao()).toEqual([META_WABA]);
    expect(await prisma.bmMeta.count()).toBe(2);
  });

  it('RF13, RF14: desconexão recusada com ativação em andamento; depois apaga tudo', async () => {
    const { admin } = await montarEquipe();
    const organizacao = { organizacaoId: admin.organizacaoId, usuarioId: admin.usuarioId };
    responderConexao(META_WABA);
    expect((await conectarPelaApi(admin, 'codigo-1')).status).toBe(201);
    const bm = await prisma.bmMeta.findFirstOrThrow({
      where: { organizacaoId: admin.organizacaoId },
    });
    responderSincronizacao(META_BM, META_WABA, [numeroGraph('7001', '+55 11 98842-7301')]);
    expect(await processarSincronizacao(bm.id)).toBe('SINCRONIZADA');
    expect(await prisma.numeroWabaMeta.count()).toBe(1);

    await prepararCompras(admin.usuarioId);
    await darSaldo(admin.organizacaoId);
    const waba = await wabaDe(admin.organizacaoId, META_WABA);
    const pedido = await criarPedido(organizacao, {
      wabaId: waba.id,
      nomeExibicao: 'Atlas Atendimento',
    });

    // RF14: ativação EM_ANDAMENTO na BM.
    const recusada = await admin.agente.delete(`/v1/meta/bms/${bm.id}`);
    expect(recusada.status).toBe(409);
    expect(corpo(recusada)).toMatchObject({ codigo: 'META_BM_COM_ATIVACAO_EM_ANDAMENTO' });
    expect(await prisma.bmMeta.count()).toBe(1);
    expect(graph.chamadas(`DELETE /${META_WABA}/subscribed_apps`)).toHaveLength(0);

    // Preparação do passo seguinte: a ativação terminou (o caminho até FALHOU tem teste próprio
    // na unidade; aqui só importa não haver ativação em andamento).
    await prisma.ativacaoWaba.updateMany({
      where: { pedidoId: pedido.dados.id },
      data: { status: 'FALHOU', falhouEm: new Date() },
    });

    // RF13: cancela a assinatura na Meta e apaga token, BM, WABAs e números.
    const desconexao = await admin.agente.delete(`/v1/meta/bms/${bm.id}`);
    expect(desconexao.status).toBe(200);
    expect(texto(corpo(desconexao)['aviso'])).toContain('remova o app');
    const cancelamento = graph.chamadas(`DELETE /${META_WABA}/subscribed_apps`);
    expect(cancelamento).toHaveLength(1);
    expect(cancelamento[0]?.cabecalhos.authorization).toBe(`Bearer ${tokenDo('codigo-1')}`);
    expect(await prisma.bmMeta.count()).toBe(0);
    expect(await prisma.wabaMeta.count()).toBe(0);
    expect(await prisma.numeroWabaMeta.count()).toBe(0);
    const ativacao = await prisma.ativacaoWaba.findUniqueOrThrow({
      where: { pedidoId: pedido.dados.id },
    });
    expect(ativacao.wabaId).toBeNull();
    expect(
      await prisma.auditoria.count({ where: { acao: 'meta.bm_desconectada', recursoId: bm.id } }),
    ).toBe(1);
  });

  it('RF11, RF12, RF15: pedido com ativação inválida é recusado sem reservar saldo', async () => {
    const organizacao = await semearOrganizacao('Loja Exemplo');
    const outra = await semearOrganizacao('Outra Loja');
    responderConexao(META_WABA, 'BLOCKED');
    responderConexao(OUTRA_META_WABA);
    const { bm } = await conectarDireto(organizacao, 'codigo-1', META_BM, META_WABA);
    await conectarDireto(outra, 'codigo-outra', OUTRA_META_BM, OUTRA_META_WABA);
    await prepararCompras(organizacao.usuarioId);
    await darSaldo(organizacao.organizacaoId);
    const waba = await wabaDe(organizacao.organizacaoId, META_WABA);
    const wabaAlheia = await wabaDe(outra.organizacaoId, OUTRA_META_WABA);

    // WABA de outra organização.
    await expect(
      criarPedido(organizacao, { wabaId: wabaAlheia.id, nomeExibicao: 'Atlas Atendimento' }),
    ).rejects.toMatchObject({ codigo: 'META_WABA_NAO_ENCONTRADA' });
    // Nome de exibição com 2 caracteres.
    await expect(
      criarPedido(organizacao, { wabaId: waba.id, nomeExibicao: 'Ab' }),
    ).rejects.toMatchObject({ codigo: 'META_NOME_EXIBICAO_INVALIDO' });
    // Saúde BLOCKED (lida na conexão) vem com o motivo e não impede; conta restrita impede.
    expect(waba.saude).toBe('BLOCKED');
    expect(waba.motivosSaude).toEqual([
      {
        entidade: 'WABA',
        codigo: 999001,
        descricao: 'Motivo fictício.',
        solucao: 'Solução fictícia.',
      },
    ]);
    const disponiveis = await caso(ListarWabasCasoDeUso).executar({
      organizacaoId: organizacao.organizacaoId,
      disponivelParaAtivacao: true,
    });
    expect(disponiveis.map((item) => item.id)).toEqual([waba.id]);
    await prisma.wabaMeta.update({ where: { id: waba.id }, data: { situacaoConta: 'RESTRITA' } });
    await expect(
      criarPedido(organizacao, { wabaId: waba.id, nomeExibicao: 'Atlas Atendimento' }),
    ).rejects.toMatchObject({ codigo: 'META_WABA_INDISPONIVEL' });

    // RF11: erro 190 numa chamada (sincronização) marca a BM e avisa os Admins.
    graph.responder(`GET /${META_BM}`, {
      status: 401,
      corpo: { error: { code: 190, error_subcode: 463, message: 'token expired' } },
    });
    expect(await caso(SincronizarBmCasoDeUso).executar({ bmId: bm.id })).toBe('REAUTORIZACAO');
    expect(await prisma.bmMeta.findUniqueOrThrow({ where: { id: bm.id } })).toMatchObject({
      status: 'EXIGE_REAUTORIZACAO',
    });
    expect(
      await prisma.notificacao.count({
        where: {
          tipo: 'meta.reautorizacao_necessaria',
          organizacaoId: organizacao.organizacaoId,
          usuarioId: organizacao.usuarioId,
        },
      }),
    ).toBe(1);
    // RF12: BM exigindo reautorização recusa a ativação (checada antes da situação da conta).
    await expect(
      criarPedido(organizacao, { wabaId: waba.id, nomeExibicao: 'Atlas Atendimento' }),
    ).rejects.toMatchObject({ codigo: 'META_BM_EXIGE_REAUTORIZACAO' });

    await esperarSemReserva(organizacao.organizacaoId);
  });

  it('RF16, RF17, RF22: ativação completa com o Simulado e PIN só para o Admin', async () => {
    const { admin, operador } = await montarEquipe();
    const organizacao = { organizacaoId: admin.organizacaoId, usuarioId: admin.usuarioId };
    responderConexao(META_WABA);
    responderAtivacao(META_WABA);
    expect((await conectarPelaApi(admin, 'codigo-1')).status).toBe(201);
    await prepararCompras(admin.usuarioId);
    await darSaldo(admin.organizacaoId);
    const waba = await wabaDe(admin.organizacaoId, META_WABA);

    const pedido = await criarPedido(organizacao, {
      wabaId: waba.id,
      nomeExibicao: 'Atlas Atendimento',
    });
    const pedidoId = pedido.dados.id;
    const ativacaoId = (await prisma.ativacaoWaba.findUniqueOrThrow({ where: { pedidoId } })).id;
    expect(
      await prisma.auditoria.count({
        where: { acao: 'meta.ativacao_iniciada', recursoId: ativacaoId },
      }),
    ).toBe(1);

    // RF22: sem PIN ainda.
    const semPin = await admin.agente.get(`/v1/meta/ativacoes/${ativacaoId}/pin`);
    expect(semPin.status).toBe(404);
    expect(corpo(semPin)).toMatchObject({ codigo: 'META_PIN_INDISPONIVEL' });

    // RF16: `pedido.numero_obtido` enfileira o passo; adiciona o número e pede o código.
    await esperarAte(async () => (await jobsAtivacao()).length > 0);
    expect(await processarAtivacoes()).toEqual(['AVANCOU', 'AVANCOU', 'AGUARDANDO']);
    const linhaPedido = await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId } });
    const numeroPedido = linhaPedido.numeroTelefone ?? '';
    expect(numeroPedido).toMatch(/^\+55119\d{8}$/);
    expect(graph.corpoDe(`POST /${META_WABA}/phone_numbers`)).toEqual({
      cc: '55',
      phone_number: numeroPedido.slice(1),
      verified_name: 'Atlas Atendimento',
    });
    expect(graph.corpoDe(`POST /${META_NUMERO}/request_code`)).toEqual({
      code_method: 'SMS',
      language: 'pt_BR',
    });
    expect(
      await prisma.ativacaoWaba.findUniqueOrThrow({ where: { id: ativacaoId } }),
    ).toMatchObject({
      etapa: 'CODIGO_SOLICITADO',
      status: 'EM_ANDAMENTO',
      numeroTelefone: numeroPedido,
      metaNumeroId: META_NUMERO,
    });

    // RF17: o Simulado entrega o código; `pedido.codigo_recebido` leva à confirmação e ao registro.
    const tentativa = await prisma.tentativa.findFirstOrThrow({ where: { pedidoId } });
    expect(
      await caso(ConsultarEstadoTentativaCasoDeUso).executar({
        tentativaId: tentativa.id,
        sequencia: null,
      }),
    ).toBe('CODIGO_RECEBIDO');
    await esperarAte(async () => (await jobsAtivacao()).length > 0);
    expect(await processarAtivacoes()).toEqual(['AVANCOU', 'CONCLUIDA']);

    const codigoPedido = (await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId } }))
      .codigoRecebido;
    expect(codigoPedido).not.toBeNull();
    const codigoEnviado = texto(graph.corpoDe(`POST /${META_NUMERO}/verify_code`)['code']);
    expect(codigoEnviado).toMatch(/^\d+$/);
    expect(codigoEnviado).toBe((codigoPedido ?? '').replace(/\D/g, ''));
    const registro = graph.corpoDe(`POST /${META_NUMERO}/register`);
    expect(registro['messaging_product']).toBe('whatsapp');
    const pinEnviado = texto(registro['pin']);
    expect(pinEnviado).toMatch(/^\d{6}$/);

    const ativacao = await prisma.ativacaoWaba.findUniqueOrThrow({ where: { id: ativacaoId } });
    expect(ativacao).toMatchObject({
      etapa: 'REGISTRADO',
      status: 'CONCLUIDA',
      etapaEmExecucao: false,
      erroCodigo: null,
    });
    const horarios = [
      ativacao.numeroAdicionadoEm,
      ativacao.codigoSolicitadoEm,
      ativacao.codigoRecebidoEm,
      ativacao.codigoConfirmadoEm,
      ativacao.registradoEm,
    ].map((data) => data?.getTime() ?? Number.NaN);
    expect(horarios.every((ms) => Number.isFinite(ms))).toBe(true);
    expect([...horarios].sort((a, b) => a - b)).toEqual(horarios);
    expect(ativacao.falhouEm).toBeNull();
    const pinCifrado = ativacao.pinCifrado ?? '';
    expect(pinCifrado).not.toContain(pinEnviado);
    expect(app.get<Cifrador>(CIFRADOR).decifrar(pinCifrado, contextoPin(ativacaoId))).toBe(
      pinEnviado,
    );
    expect(
      await prisma.auditoria.count({
        where: { acao: 'meta.numero_registrado', recursoId: ativacaoId },
      }),
    ).toBe(1);
    // RNF03: toda chamada com token levou o appsecret_proof.
    const token = tokenDo('codigo-1');
    for (const chamada of graph.servidor.recebidas) {
      // Estas duas usam as credenciais do app, não o token do cliente.
      if (/\/(oauth\/access_token|debug_token)$/.test(chamada.caminho)) continue;
      expect(chamada.consulta.get('appsecret_proof')).toBe(provaDo(token));
    }

    // RF22: Operador lê a ativação (sem o PIN), mas não vê o PIN; Admin vê e fica auditado.
    const vista = await operador.agente.get(`/v1/meta/ativacoes/${ativacaoId}`);
    expect(vista.status).toBe(200);
    expect(corpo(vista)).toMatchObject({ etapa: 'REGISTRADO', status: 'CONCLUIDA', temPin: true });
    expect(corpo(vista)).not.toHaveProperty('pin');
    const negado = await operador.agente.get(`/v1/meta/ativacoes/${ativacaoId}/pin`);
    expect(negado.status).toBe(403);
    const comPin = await admin.agente.get(`/v1/meta/ativacoes/${ativacaoId}/pin`);
    expect(comPin.status).toBe(200);
    expect(corpo(comPin)['pin']).toBe(pinEnviado);
    expect(texto(corpo(comPin)['aviso'])).not.toBe('');
    const auditoriaPin = await prisma.auditoria.findMany({
      where: { acao: 'meta.pin_visualizado', recursoId: ativacaoId },
    });
    expect(auditoriaPin).toHaveLength(1);
    expect(auditoriaPin[0]?.atorId).toBe(admin.usuarioId);
    // RF06: o PIN não vai para a auditoria nem para o log do adaptador.
    expect(JSON.stringify(auditoriaPin)).not.toContain(pinEnviado);
    expect(registroGraph.texto()).not.toContain(`"${pinEnviado}"`);
    expect(logs.linhas.join('')).not.toContain(`"${pinEnviado}"`);
  });

  it('RF25 a RF28: verificação, entrega assinada, repetida e inválida; banimento nas duas organizações', async () => {
    // RF25: desafio da verificação.
    const desafio = await http(app).get('/v1/webhooks/meta').query({
      'hub.mode': 'subscribe',
      'hub.verify_token': TOKEN_VERIFICACAO,
      'hub.challenge': '1158201444',
    });
    expect(desafio.status).toBe(200);
    expect(desafio.text).toBe('1158201444');
    const tokenErrado = await http(app).get('/v1/webhooks/meta').query({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'token-errado-de-teste-1234',
      'hub.challenge': '1158201444',
    });
    expect(tokenErrado.status).toBe(403);

    // A mesma WABA da Meta conectada em duas organizações.
    const organizacao = await semearOrganizacao('Loja Exemplo');
    const outra = await semearOrganizacao('Outra Loja');
    responderConexao(META_WABA);
    await conectarDireto(organizacao, 'codigo-1', META_BM, META_WABA);
    await conectarDireto(outra, 'codigo-outra', OUTRA_META_BM, META_WABA);

    const corpoWebhook = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: META_WABA,
          time: 1765100000,
          changes: [
            {
              field: 'account_update',
              value: {
                event: 'DISABLED_UPDATE',
                ban_info: { waba_ban_state: ['DISABLE'], waba_ban_date: '2026-12-07' },
              },
            },
          ],
        },
      ],
    });
    const assinar = (conteudo: string, segredo = APP_SECRET): string =>
      `sha256=${createHmac('sha256', segredo).update(conteudo).digest('hex')}`;
    const entregar = (conteudo: string, assinatura?: string) => {
      const requisicao = http(app)
        .post('/v1/webhooks/meta')
        .set('content-type', 'application/json');
      return (
        assinatura === undefined ? requisicao : requisicao.set('x-hub-signature-256', assinatura)
      ).send(conteudo);
    };
    const jobsWebhook = (): Promise<Job[]> => filaWebhooks.getJobs(['waiting'], 0, -1);

    // RF26: assinatura válida enfileira; o mesmo corpo de novo não enfileira outro.
    const entregue = await entregar(corpoWebhook, assinar(corpoWebhook));
    expect(entregue.status).toBe(200);
    expect(corpo(entregue)).toEqual({ recebido: true });
    expect((await jobsWebhook()).map((job) => job.id)).toEqual([
      `meta-webhook-${sha256(corpoWebhook)}`,
    ]);
    expect((await entregar(corpoWebhook, assinar(corpoWebhook))).status).toBe(200);
    expect(await jobsWebhook()).toHaveLength(1);

    // RF27: assinatura inválida ou ausente: 401, nada enfileirado e aviso no log.
    const outroCorpo = corpoWebhook.replace('1765100000', '1765100001');
    const invalida = await entregar(outroCorpo, assinar(outroCorpo, 'outro-segredo'));
    expect(invalida.status).toBe(401);
    expect(corpo(invalida)).toMatchObject({ codigo: 'META_WEBHOOK_ASSINATURA_INVALIDA' });
    expect((await entregar(outroCorpo)).status).toBe(401);
    expect(await jobsWebhook()).toHaveLength(1);
    expect(
      logs.linhas.some((linha) => linha.includes('webhook da meta com assinatura invalida')),
    ).toBe(true);

    // RF28: o processamento marca a WABA como BANIDA nas duas organizações.
    const [job] = await jobsWebhook();
    if (job === undefined) throw new Error('sem job do webhook');
    expect(await app.get(WebhooksMetaProcessador).process(job)).toEqual({
      aplicadas: 1,
      ignoradas: 0,
    });
    const wabas = await prisma.wabaMeta.findMany({ where: { metaWabaId: META_WABA } });
    expect(wabas).toHaveLength(2);
    expect(wabas.map((waba) => waba.situacaoConta)).toEqual(['BANIDA', 'BANIDA']);

    // Nova ativação nessa WABA é recusada, sem reserva.
    await prepararCompras(organizacao.usuarioId);
    await darSaldo(organizacao.organizacaoId);
    const waba = await wabaDe(organizacao.organizacaoId, META_WABA);
    await expect(
      criarPedido(organizacao, { wabaId: waba.id, nomeExibicao: 'Atlas Atendimento' }),
    ).rejects.toMatchObject({ codigo: 'META_WABA_INDISPONIVEL' });
    await esperarSemReserva(organizacao.organizacaoId);
  });
});
