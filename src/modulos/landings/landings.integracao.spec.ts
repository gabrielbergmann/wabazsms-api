import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import sharp from 'sharp';
import { ArmazenamentoMemoria, dadosCompletos } from '../../../test/falsos/landings';
import { http } from '../../../test/integracao/http';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { ARMAZENAMENTO_OBJETOS } from '../../compartilhado/aplicacao/armazenamento-objetos.porta';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import type { ErroDominio } from '../../compartilhado/dominio/erro-dominio';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { AjustarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import { ApagarLandingsVencidasCasoDeUso } from './aplicacao/casos-de-uso/apagar-landings-vencidas.caso-de-uso';
import { CriarLandingCasoDeUso } from './aplicacao/casos-de-uso/criar-landing.caso-de-uso';
import { DefinirPrecoLandingCasoDeUso } from './aplicacao/casos-de-uso/definir-preco-landing.caso-de-uso';
import { EnviarImagemLandingCasoDeUso } from './aplicacao/casos-de-uso/enviar-imagem-landing.caso-de-uso';
import { GerarPreviaLandingCasoDeUso } from './aplicacao/casos-de-uso/gerar-previa-landing.caso-de-uso';
import { ListarLandingsCasoDeUso } from './aplicacao/casos-de-uso/listar-landings.caso-de-uso';
import { PublicarLandingCasoDeUso } from './aplicacao/casos-de-uso/publicar-landing.caso-de-uso';
import { RetirarLandingCasoDeUso } from './aplicacao/casos-de-uso/retirar-landing.caso-de-uso';
import { VencerLandingCasoDeUso } from './aplicacao/casos-de-uso/vencer-landing.caso-de-uso';
import {
  AgendadorRotinasLandings,
  LandingsProcessador,
} from './infraestrutura/filas/landings.processadores';

/**
 * Landings ponta a ponta contra PostgreSQL e Redis reais (spec 008): cobrança direta no
 * livro-caixa da carteira, publicações imutáveis, slug único, prévia no Redis, `sharp` de
 * verdade e o host público (`<slug>.lp.localhost`) com CSP e 404 genérico. O armazenamento
 * de objetos é FALSO em memória: nunca chama S3. Escrito sem Docker disponível: roda com
 * `pnpm test:integration`.
 */
describe('landings (integração com PostgreSQL e Redis)', () => {
  const armazenamento = new ArmazenamentoMemoria();
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let organizacaoId: string;
  let usuarioId: string;

  beforeAll(async () => {
    app = await criarAplicacao(
      [],
      [
        { provide: ARMAZENAMENTO_OBJETOS, useValue: armazenamento },
        // A varredura e a limpeza são chamadas pelo teste, não pelo Job Scheduler.
        { provide: AgendadorRotinasLandings, useValue: {} },
      ],
    );
    await pararWorker(app.get(LandingsProcessador));
    prisma = app.get(PrismaServico);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    armazenamento.objetos.clear();
    const agora = new Date();
    usuarioId = randomUUID();
    organizacaoId = randomUUID();
    await prisma.usuario.create({
      data: {
        id: usuarioId,
        nome: 'Maria Souza',
        email: `maria-${usuarioId}@exemplo.com.br`,
        status: 'ATIVO',
        emailConfirmadoEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.organizacao.create({
      data: {
        id: organizacaoId,
        nome: 'Loja Exemplo',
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
    await app.get(AjustarSaldoCasoDeUso).executar({
      organizacaoId,
      valor: Dinheiro.deCentavos(10_000n),
      motivo: 'Saldo de teste',
      autor: { tipo: 'SISTEMA', id: null },
      ajusteId: randomUUID(),
    });
    // O TRUNCATE do limparBanco apaga os preços iniciais da migração: grava de novo.
    const definir = app.get(DefinirPrecoLandingCasoDeUso);
    for (const [prazoHoras, precoCentavos] of [
      [24, 1500],
      [48, 2000],
      [72, 2500],
    ] as const) {
      await definir.executar({ prazoHoras, precoCentavos, usuarioId });
    }
  });

  function criar(slug = 'atlas') {
    return app.get(CriarLandingCasoDeUso).executar({
      organizacaoId,
      usuarioId,
      nome: 'Site Atlas',
      slug,
      dados: dadosCompletos(),
    });
  }

  function publicar(landingId: string, prazoHoras = 24) {
    return app.get(PublicarLandingCasoDeUso).executar({
      organizacaoId,
      landingId,
      prazoHoras,
      cienteSemGarantia: true,
      usuarioId,
    });
  }

  async function saldoCentavos(): Promise<bigint> {
    const saldo = await app.get(ConsultarSaldoCasoDeUso).executar({ organizacaoId });
    return saldo.saldoDisponivel.centavos;
  }

  it('publica, cobra uma vez no livro-caixa e serve a página no host da landing', async () => {
    const criada = await criar();
    const { publicacao } = await publicar(criada.dados.id);
    expect(await saldoCentavos()).toBe(8_500n);
    expect(await prisma.publicacaoLanding.count({ where: { landingId: criada.dados.id } })).toBe(1);
    expect(publicacao.preco.centavos).toBe(1500n);

    const pagina = await http(app)
      .get('/')
      .set('Host', 'atlas.lp.localhost:3333')
      .set('Cookie', 'wabazsms_sessao=qualquer');
    expect(pagina.status).toBe(200);
    expect(pagina.headers['content-security-policy']).toBe(
      "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    expect(pagina.headers['set-cookie']).toBeUndefined();
    expect(pagina.headers['x-powered-by']).toBeUndefined();
    expect(pagina.text).toContain('Atlas Comunicação Digital');
    expect(pagina.text).not.toMatch(/<script/i);

    const estilo = await http(app).get('/estilo.css').set('Host', 'atlas.lp.localhost');
    expect(estilo.headers['content-type']).toContain('text/css');

    // No host da landing, as rotas da API não existem (RF25).
    const rotaApi = await http(app).get('/v1/sessao').set('Host', 'atlas.lp.localhost:3333');
    expect(rotaApi.status).toBe(404);
    expect(rotaApi.text).toContain('Página indisponível');

    // A API continua no host normal.
    const api = await http(app).get('/v1/saude');
    expect(api.status).not.toBe(404);
  });

  it('publicações simultâneas da mesma landing cobram uma vez só (FOR UPDATE)', async () => {
    const criada = await criar();
    const resultados = await Promise.allSettled([
      publicar(criada.dados.id),
      publicar(criada.dados.id),
      publicar(criada.dados.id),
    ]);
    const ok = resultados.filter((resultado) => resultado.status === 'fulfilled');
    expect(ok).toHaveLength(1);
    const recusas = resultados.flatMap((resultado) =>
      resultado.status === 'rejected' ? [(resultado.reason as ErroDominio).codigo] : [],
    );
    expect(recusas).toEqual(['LANDING_JA_PUBLICADA', 'LANDING_JA_PUBLICADA']);
    expect(await saldoCentavos()).toBe(8_500n);
  });

  it('saldo insuficiente não publica nem grava publicação', async () => {
    const criada = await criar();
    await app.get(AjustarSaldoCasoDeUso).executar({
      organizacaoId,
      valor: Dinheiro.deCentavos(-9_000n),
      motivo: 'Zerar quase tudo',
      autor: { tipo: 'SISTEMA', id: null },
      ajusteId: randomUUID(),
    });
    await expect(publicar(criada.dados.id)).rejects.toMatchObject({
      codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
    });
    expect(await prisma.publicacaoLanding.count()).toBe(0);
    const landing = await prisma.landing.findUniqueOrThrow({ where: { id: criada.dados.id } });
    expect(landing.status).toBe('RASCUNHO');
  });

  it('slug único entre organizações e criações simultâneas', async () => {
    const resultados = await Promise.allSettled([criar('mesmo'), criar('mesmo')]);
    const recusas = resultados.flatMap((resultado) =>
      resultado.status === 'rejected' ? [(resultado.reason as ErroDominio).codigo] : [],
    );
    expect(recusas).toEqual(['LANDING_SLUG_INDISPONIVEL']);
  });

  it('publicação é imutável no banco (gatilho)', async () => {
    const criada = await criar();
    const { publicacao } = await publicar(criada.dados.id);
    await expect(
      prisma.publicacaoLanding.update({ where: { id: publicacao.id }, data: { prazoHoras: 72 } }),
    ).rejects.toThrow();
    await expect(
      prisma.publicacaoLanding.delete({ where: { id: publicacao.id } }),
    ).rejects.toThrow();
  });

  it('imagem real pelo sharp: regravada em WebP e servida no host público', async () => {
    const criada = await criar();
    const png = await sharp({
      create: { width: 64, height: 32, channels: 3, background: '#1f6feb' },
    })
      .png()
      .toBuffer();
    const imagem = await app.get(EnviarImagemLandingCasoDeUso).executar({
      organizacaoId,
      landingId: criada.dados.id,
      uso: 'LOGO',
      conteudo: png,
    });
    expect(imagem).toMatchObject({ largura: 64, altura: 32 });
    await publicar(criada.dados.id);

    const resposta = await http(app)
      .get(`/imagens/${imagem.id}.webp`)
      .set('Host', 'atlas.lp.localhost');
    expect(resposta.status).toBe(200);
    expect(resposta.headers['content-type']).toBe('image/webp');
    expect(resposta.headers['cache-control']).toBe('public, max-age=300');
  });

  it('prévia de rascunho pelo token do Redis: noindex, sem cache e só para o slug certo', async () => {
    const criada = await criar();
    const { url } = await app
      .get(GerarPreviaLandingCasoDeUso)
      .executar({ organizacaoId, landingId: criada.dados.id });
    const token = new URL(url).searchParams.get('previa') ?? '';

    const previa = await http(app).get(`/?previa=${token}`).set('Host', 'atlas.lp.localhost');
    expect(previa.status).toBe(200);
    expect(previa.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(previa.headers['cache-control']).toBe('no-store');

    const semToken = await http(app).get('/').set('Host', 'atlas.lp.localhost');
    expect(semToken.status).toBe(404);
    await criar('outra');
    const outroSlug = await http(app).get(`/?previa=${token}`).set('Host', 'outra.lp.localhost');
    expect(outroSlug.status).toBe(404);
  });

  it('retirada pela plataforma tira do ar na hora; métodos de escrita recebem 405', async () => {
    const criada = await criar();
    await publicar(criada.dados.id);
    await app.get(RetirarLandingCasoDeUso).executar({
      landingId: criada.dados.id,
      motivo: 'Denúncia de golpe',
      usuarioId,
    });
    const pagina = await http(app).get('/').set('Host', 'atlas.lp.localhost');
    expect(pagina.status).toBe(404);
    expect(pagina.text).toContain('Página indisponível');
    const escrita = await http(app).post('/').set('Host', 'atlas.lp.localhost');
    expect(escrita.status).toBe(405);
  });

  it('vence no prazo e é apagada após a retenção, liberando o slug', async () => {
    const criada = await criar();
    await publicar(criada.dados.id);
    // Simula o fim do prazo: o job atrasado chega com o `venceEm` gravado.
    const passado = new Date(Date.now() - 1000);
    await prisma.landing.update({ where: { id: criada.dados.id }, data: { venceEm: passado } });
    expect(
      await app.get(VencerLandingCasoDeUso).executar({
        landingId: criada.dados.id,
        venceEm: passado,
      }),
    ).toBe(true);
    const pagina = await http(app).get('/').set('Host', 'atlas.lp.localhost');
    expect(pagina.status).toBe(404);

    await prisma.landing.update({
      where: { id: criada.dados.id },
      data: { vencidaEm: new Date(Date.now() - 31 * 86_400_000) },
    });
    expect(await app.get(ApagarLandingsVencidasCasoDeUso).executar()).toBe(1);
    const apagada = await prisma.landing.findUniqueOrThrow({ where: { id: criada.dados.id } });
    expect(apagada.status).toBe('APAGADA');
    expect(apagada.slug).toBeNull();
    const pagina2 = await app.get(ListarLandingsCasoDeUso).executar({
      organizacaoId,
      pagina: 1,
      tamanho: 20,
    });
    expect(pagina2.total).toBe(0);
    await expect(criar('atlas')).resolves.toBeDefined();
  });
});
