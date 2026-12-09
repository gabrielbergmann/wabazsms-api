import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Redis } from 'ioredis';
import { EnviadorEmailFalso, tokenDoEmail } from '../../../test/falsos/enviador-email';
import { RoboFalso } from '../../../test/falsos/identidade';
import { NumerosFalsos } from '../../../test/falsos/pedidos';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import {
  type Agente,
  cadastrar,
  codigoTotp,
  corpo,
  liberarLimiteIp,
  navegador,
  passoAtual,
} from '../../../test/integracao/identidade';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { ENVIADOR_EMAIL } from '../../compartilhado/aplicacao/enviador-email.porta';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../compartilhado/infraestrutura/redis/redis.modulo';
import { VERIFICADOR_ROBO } from '../identidade/aplicacao/portas/verificador-robo.porta';
import { CriarPedidoCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import { RegistrarCodigoPedidoCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/registrar-codigo-pedido.caso-de-uso';
import { NUMEROS_PORTA } from '../pedidos/aplicacao/portas/numeros.porta';
import {
  AgendadorRotinasPedidos,
  CicloPedidosProcessador,
  ManutencaoPedidosProcessador,
} from '../pedidos/infraestrutura/filas/pedidos.processadores';

/**
 * Administração da plataforma ponta a ponta contra PostgreSQL e Redis reais (spec 010): perfis
 * e 2FA na guarda, Suporte só leitura, ajuste e estorno manuais com `Idempotency-Key`,
 * bloqueios e auditoria. Fornecedor de números FALSO em memória (nunca chama provedor), e-mail
 * e Turnstile falsos. Escrito sem Docker disponível: roda com `pnpm test:integration`.
 */

const MOTIVO = 'Pedido do cliente pelo suporte';

interface Conta {
  agente: Agente;
  usuarioId: string;
  organizacaoId: string;
}

function texto(valor: unknown): string {
  if (typeof valor !== 'string') throw new Error('esperava texto');
  return valor;
}

describe('administração da plataforma (integração, spec 010)', () => {
  const emails = new EnviadorEmailFalso();
  const numeros = new NumerosFalsos({ agora: () => new Date(Date.now() - 300_000) });
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;

  beforeAll(async () => {
    app = await criarAplicacao(
      [],
      [
        { provide: VERIFICADOR_ROBO, useValue: new RoboFalso() },
        { provide: ENVIADOR_EMAIL, useValue: emails },
        { provide: NUMEROS_PORTA, useValue: numeros },
        { provide: AgendadorRotinasPedidos, useValue: {} },
      ],
    );
    await pararWorker(app.get(CicloPedidosProcessador));
    await pararWorker(app.get(ManutencaoPedidosProcessador));
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await redis.flushdb();
    emails.mensagens.length = 0;
    numeros.tentativas.clear();
    numeros.proximos = [];
  });

  afterAll(async () => {
    await app.close();
  });

  /** Cadastro pela API, confirmação do e-mail e organização inicial (fluxo da 002). */
  async function criarConta(email: string): Promise<Conta> {
    await liberarLimiteIp(redis);
    const agente = navegador(app);
    expect((await cadastrar(agente, { email })).status).toBe(201);
    const [mensagem] = await emails.esperar(email, 'confirmacao_email');
    const confirmacao = await agente
      .post('/v1/autenticacao/email/confirmar')
      .send({ token: tokenDoEmail(mensagem) });
    expect(confirmacao.status).toBe(200);
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    const membro = await prisma.membro.findFirstOrThrow({ where: { usuarioId: usuario.id } });
    return { agente, usuarioId: usuario.id, organizacaoId: membro.organizacaoId };
  }

  /** Ativa a 2FA pela API: a sessão nova fica com o segundo fator verificado. */
  async function ativarDoisFatores(conta: Conta): Promise<void> {
    const configuracao = await conta.agente.post('/v1/conta/dois-fatores/configuracao');
    expect(configuracao.status).toBe(200);
    const segredo = texto(corpo(configuracao)['segredoBase32']);
    const ativacao = await conta.agente
      .post('/v1/conta/dois-fatores/ativar')
      .send({ codigo: codigoTotp(segredo, passoAtual()) });
    expect(ativacao.status).toBe(200);
  }

  /** Perfil da plataforma gravado como o script `definir-perfil` faz; 2FA opcional. */
  async function criarOperadorPlataforma(
    email: string,
    perfil: 'SUPER_ADMIN' | 'SUPORTE',
    comDoisFatores = true,
  ): Promise<Conta> {
    const conta = await criarConta(email);
    await prisma.usuario.update({
      where: { id: conta.usuarioId },
      data: { perfilPlataforma: perfil },
    });
    if (comDoisFatores) await ativarDoisFatores(conta);
    return conta;
  }

  /** Pedido Silver de 1300 com código recebido (captura feita pela 006). */
  async function pedidoCapturado(cliente: Conta): Promise<string> {
    await app.get(DefinirPrecoNivelCasoDeUso).executar({
      nivel: 'SILVER',
      precoCentavos: 1300,
      usuarioId: cliente.usuarioId,
    });
    const criado = await app.get(CriarPedidoCasoDeUso).executar({
      organizacaoId: cliente.organizacaoId,
      usuarioId: cliente.usuarioId,
      chaveApiId: null,
      nivel: 'SILVER',
      aceiteVendaConcluida: true,
      ativacaoWaba: null,
    });
    const pedidoId = criado.dados.id;
    const linha = await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId } });
    const tentativaId = linha.tentativaAtualId ?? '';
    numeros.entregarCodigo(tentativaId, '482915');
    await app.get(RegistrarCodigoPedidoCasoDeUso).executar({ pedidoId, tentativaId });
    return pedidoId;
  }

  function ajuste(sa: Conta, organizacaoId: string, valorCentavos: number, chave = randomUUID()) {
    return sa.agente
      .post(`/v1/plataforma/organizacoes/${organizacaoId}/carteira/ajustes`)
      .set('Idempotency-Key', chave)
      .send({ valorCentavos, motivo: MOTIVO });
  }

  it('RF01, RF02: sem perfil 403; Super Admin sem 2FA 403; com 2FA 200', async () => {
    const cliente = await criarConta('cliente@exemplo.com');
    const semPerfil = await cliente.agente.get('/v1/plataforma/painel');
    expect([semPerfil.status, corpo(semPerfil)['codigo']]).toEqual([
      403,
      'PLATAFORMA_ACESSO_NEGADO',
    ]);

    const semDoisFatores = await criarOperadorPlataforma('sa1@exemplo.com', 'SUPER_ADMIN', false);
    const sem2fa = await semDoisFatores.agente.get('/v1/plataforma/painel');
    expect([sem2fa.status, corpo(sem2fa)['codigo']]).toEqual([
      403,
      'ACESSO_SEGUNDO_FATOR_OBRIGATORIO',
    ]);

    const sa = await criarOperadorPlataforma('sa2@exemplo.com', 'SUPER_ADMIN');
    const painel = await sa.agente.get('/v1/plataforma/painel');
    expect(painel.status).toBe(200);
    expect(corpo(painel)).toHaveProperty('financeiro');
  });

  it('RF03: Suporte lê tudo e recebe PLATAFORMA_SOMENTE_LEITURA ao configurar, sem mudar o banco', async () => {
    const suporte = await criarOperadorPlataforma('suporte@exemplo.com', 'SUPORTE');
    for (const rota of [
      '/v1/plataforma/painel',
      '/v1/plataforma/provedores',
      '/v1/plataforma/precos-niveis',
      '/v1/plataforma/precos-landing',
      '/v1/plataforma/cotacao-dolar',
      '/v1/plataforma/organizacoes',
      '/v1/plataforma/usuarios',
      '/v1/plataforma/pedidos',
      '/v1/plataforma/recargas',
      '/v1/plataforma/landings',
      '/v1/plataforma/auditoria',
    ]) {
      expect([rota, (await suporte.agente.get(rota)).status]).toEqual([rota, 200]);
    }
    const antes = await prisma.provedor.findMany({ orderBy: { codigo: 'asc' } });
    const recusa = await suporte.agente
      .patch('/v1/plataforma/provedores/SIMULADO')
      .send({ ativo: false });
    expect([recusa.status, corpo(recusa)['codigo']]).toEqual([403, 'PLATAFORMA_SOMENTE_LEITURA']);
    expect(await prisma.provedor.findMany({ orderBy: { codigo: 'asc' } })).toEqual(antes);
  });

  it('RF25, RF26, RF22, RF24: ajuste idempotente na mesma transação da auditoria; débito acima do saldo 422', async () => {
    const sa = await criarOperadorPlataforma('sa@exemplo.com', 'SUPER_ADMIN');
    const cliente = await criarConta('cliente@exemplo.com');
    const chave = randomUUID();

    const primeiro = await ajuste(sa, cliente.organizacaoId, 5000, chave);
    expect(primeiro.status).toBe(201);
    const repetido = await ajuste(sa, cliente.organizacaoId, 5000, chave);
    expect(repetido.status).toBe(201);
    expect(repetido.body).toEqual(primeiro.body);
    expect(
      await prisma.lancamento.count({
        where: { organizacaoId: cliente.organizacaoId, tipo: 'AJUSTE' },
      }),
    ).toBe(1);
    expect(corpo(primeiro)['saldoDisponivelCentavos']).toBe(5000);
    expect(
      await prisma.auditoria.count({
        where: { acao: 'carteira.ajuste_manual', organizacaoId: cliente.organizacaoId },
      }),
    ).toBe(1);

    const insuficiente = await ajuste(sa, cliente.organizacaoId, -10_000);
    expect([insuficiente.status, corpo(insuficiente)['codigo']]).toEqual([
      422,
      'CARTEIRA_SALDO_INSUFICIENTE',
    ]);
    const acima = await ajuste(sa, cliente.organizacaoId, 1_000_001);
    expect([acima.status, corpo(acima)['codigo']]).toEqual([
      422,
      'PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE',
    ]);
    const motivoCurto = await sa.agente
      .post(`/v1/plataforma/organizacoes/${cliente.organizacaoId}/carteira/ajustes`)
      .set('Idempotency-Key', randomUUID())
      .send({ valorCentavos: 100, motivo: 'curto' });
    expect(motivoCurto.status).toBe(400);

    const extrato = await sa.agente
      .get(`/v1/plataforma/organizacoes/${cliente.organizacaoId}/carteira/lancamentos`)
      .query({ tipo: 'AJUSTE' });
    expect(extrato.status).toBe(200);
    const itens = (extrato.body as { itens: { tipo: string }[] }).itens;
    expect(itens.map((item) => item.tipo)).toEqual(['AJUSTE']);

    const trilha = await sa.agente
      .get('/v1/plataforma/auditoria')
      .query({ acao: 'carteira.ajuste_manual' });
    const registros = (trilha.body as { itens: { acao: string; ip: string | null }[] }).itens;
    expect(registros.map((registro) => registro.acao)).toEqual(['carteira.ajuste_manual']);
    expect(registros[0]?.ip).not.toBeNull();
  });

  it('RF27, RF28: estorno de 500 em 1300; o segundo de 900 passa do máximo de 800; outra organização 404', async () => {
    const sa = await criarOperadorPlataforma('sa@exemplo.com', 'SUPER_ADMIN');
    const cliente = await criarConta('cliente@exemplo.com');
    await ajuste(sa, cliente.organizacaoId, 10_000);
    const pedidoId = await pedidoCapturado(cliente);
    const estornar = (organizacaoId: string, valorCentavos: number) =>
      sa.agente
        .post(`/v1/plataforma/organizacoes/${organizacaoId}/pedidos/${pedidoId}/estornos`)
        .set('Idempotency-Key', randomUUID())
        .send({ valorCentavos, motivo: MOTIVO });

    const primeiro = await estornar(cliente.organizacaoId, 500);
    expect(primeiro.status).toBe(201);
    expect(corpo(primeiro)['valorEstornadoTotalCentavos']).toBe(500);
    expect(
      await prisma.lancamento.count({
        where: { organizacaoId: cliente.organizacaoId, tipo: 'ESTORNO' },
      }),
    ).toBe(1);

    const acima = await estornar(cliente.organizacaoId, 900);
    expect([acima.status, corpo(acima)['codigo']]).toEqual([422, 'PLATAFORMA_ESTORNO_INVALIDO']);
    expect(corpo(acima)['maximoEstornavelCentavos']).toBe(800);

    const outra = await estornar(randomUUID(), 100);
    expect([outra.status, corpo(outra)['codigo']]).toEqual([
      404,
      'PLATAFORMA_PEDIDO_NAO_ENCONTRADO',
    ]);

    const detalhe = await sa.agente.get(`/v1/plataforma/pedidos/${pedidoId}`);
    expect(detalhe.status).toBe(200);
    expect(JSON.stringify(detalhe.body)).not.toContain('482915');
    expect(JSON.stringify(detalhe.body)).not.toContain('"codigoRecebido"');
  });

  it('RF17, RF18, RF19: bloqueios encerram sessões, protegem Super Admin e barram a organização', async () => {
    const sa = await criarOperadorPlataforma('sa@exemplo.com', 'SUPER_ADMIN');
    const cliente = await criarConta('cliente@exemplo.com');

    const proprio = await sa.agente
      .post(`/v1/plataforma/usuarios/${sa.usuarioId}/bloquear`)
      .send({ motivo: MOTIVO });
    expect([proprio.status, corpo(proprio)['codigo']]).toEqual([
      422,
      'PLATAFORMA_USUARIO_PROTEGIDO',
    ]);

    const organizacao = await sa.agente
      .post(`/v1/plataforma/organizacoes/${cliente.organizacaoId}/bloquear`)
      .send({ motivo: MOTIVO });
    expect(organizacao.status).toBe(200);
    const barrada = await cliente.agente.get('/v1/pedidos');
    expect([barrada.status, corpo(barrada)['codigo']]).toEqual([403, 'ORGANIZACAO_BLOQUEADA']);
    await sa.agente
      .post(`/v1/plataforma/organizacoes/${cliente.organizacaoId}/desbloquear`)
      .send({ motivo: MOTIVO });
    expect((await cliente.agente.get('/v1/pedidos')).status).toBe(200);

    const usuario = await sa.agente
      .post(`/v1/plataforma/usuarios/${cliente.usuarioId}/bloquear`)
      .send({ motivo: MOTIVO });
    expect(usuario.status).toBe(200);
    expect((await cliente.agente.get('/v1/pedidos')).status).toBe(401);
    expect(
      await prisma.auditoria.count({
        where: { acao: { startsWith: 'plataforma.' }, atorId: sa.usuarioId },
      }),
    ).toBeGreaterThanOrEqual(3);
  });
});
