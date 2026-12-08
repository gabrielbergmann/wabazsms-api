import { describe, expect, it } from '@jest/globals';
import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  PayloadTooLargeException,
  StreamableFile,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { of } from 'rxjs';
import {
  criarLanding,
  dadosCompletos,
  type KitLandings,
  montarLandings,
  ORGANIZACAO_ID,
  USUARIO_ID,
} from '../../../../test/falsos/landings';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type { Ambiente } from '../../../compartilhado/infraestrutura/config/ambiente.esquema';
import { LandingsControlador } from './landings.controlador';
import {
  atualizarLandingEsquema,
  catalogoVisualEsquema,
  criarLandingEsquema,
  dadosLandingEsquema,
  disponibilidadeSlugEsquema,
  enviarImagemEsquema,
  imagemLandingRespostaEsquema,
  landingRespostaEsquema,
  listarLandingsEsquema,
  paginaLandingsEsquema,
  precosLandingEsquema,
  previaLandingEsquema,
  publicacoesLandingEsquema,
  publicarLandingEsquema,
  resultadoPublicacaoEsquema,
  textosLegaisEsquema,
} from './landings.esquemas';
import { organizacaoAtiva } from './mapeadores';
import { type ArquivoEnviado, UploadImagemInterceptor } from './upload-imagem.interceptor';

const USUARIO: UsuarioAutenticado = {
  usuarioId: USUARIO_ID,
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

const ARQUIVO: ArquivoEnviado = {
  buffer: Buffer.from('png'),
  size: 3,
  mimetype: 'image/jpeg',
  originalname: 'foto.jpg',
};

function controlador(kit: KitLandings): LandingsControlador {
  return new LandingsControlador(
    kit.modelos,
    kit.listarPrecos,
    kit.verificarSlug,
    kit.listar,
    kit.criar,
    kit.obter,
    kit.atualizar,
    kit.excluir,
    kit.textosLegais,
    kit.enviarImagem,
    kit.conteudoImagem,
    kit.removerImagem,
    kit.previa,
    kit.publicar,
    kit.renovar,
    kit.listarPublicacoes,
  );
}

function valido(esquema: { safeParse(valor: unknown): { success: boolean } }, valor: unknown) {
  return esquema.safeParse(valor).success;
}

describe('apresentação das landings', () => {
  it('catálogo, preços e verificação de slug seguem o contrato', async () => {
    const kit = montarLandings();
    const rotas = controlador(kit);
    expect(valido(catalogoVisualEsquema, rotas.modelos())).toBe(true);
    const precos = await rotas.precos();
    expect(precos.itens).toEqual([
      { prazoHoras: 24, precoCentavos: 1500 },
      { prazoHoras: 48, precoCentavos: 2000 },
      { prazoHoras: 72, precoCentavos: 2500 },
    ]);
    expect(valido(precosLandingEsquema, precos)).toBe(true);
    const disponivel = await rotas.verificar({ slug: 'atlas' });
    expect(valido(disponibilidadeSlugEsquema, disponivel)).toBe(true);
  });

  it('cria, obtém, atualiza, lista e exclui no formato do contrato', async () => {
    const kit = montarLandings();
    const rotas = controlador(kit);
    const criada = await rotas.criar(
      // O corpo passa pelo esquema de entrada, como no pipe global.
      criarLandingEsquema.parse({ nome: 'Site Atlas', slug: 'atlas', dados: dadosCompletos() }),
      USUARIO,
    );
    expect(criada).toMatchObject({
      slug: 'atlas',
      status: 'RASCUNHO',
      url: 'http://atlas.lp.localhost:3333',
      venceEm: null,
    });
    expect(valido(landingRespostaEsquema, criada)).toBe(true);

    const sem = await rotas.criar({ nome: 'Outro site' }, USUARIO);
    expect(sem.pendencias.length).toBeGreaterThan(0);

    expect(await rotas.obter({ id: criada.id }, USUARIO)).toEqual(criada);
    const atualizada = await rotas.atualizar(
      { id: criada.id },
      { nome: 'Novo nome', slug: 'atlas-novo', dados: { legal: { termosUso: 'Novos.' } } },
      USUARIO,
    );
    expect(atualizada).toMatchObject({ nome: 'Novo nome', slug: 'atlas-novo' });
    expect(await rotas.atualizar({ id: criada.id }, {}, USUARIO)).toMatchObject({
      nome: 'Novo nome',
    });

    const pagina = await rotas.listar({ pagina: 1, tamanho: 20 }, USUARIO);
    expect(pagina.total).toBe(2);
    expect(valido(paginaLandingsEsquema, pagina)).toBe(true);
    const rascunhos = await rotas.listar({ pagina: 1, tamanho: 20, status: 'PUBLICADA' }, USUARIO);
    expect(rascunhos.itens).toEqual([]);

    const textos = await rotas.textos({ id: criada.id }, USUARIO);
    expect(valido(textosLegaisEsquema, textos)).toBe(true);

    await rotas.excluir({ id: criada.id }, USUARIO);
    expect(kit.auditoria.entradas.map((entrada) => entrada.acao)).toContain('landing.excluida');
  });

  it('imagem: envia, lê o conteúdo em WebP e remove', async () => {
    const kit = montarLandings();
    const rotas = controlador(kit);
    const criada = await criarLanding(kit);
    const imagem = await rotas.enviar({ id: criada.dados.id }, { uso: 'LOGO' }, ARQUIVO, USUARIO);
    expect(valido(imagemLandingRespostaEsquema, imagem)).toBe(true);

    const conteudo = await rotas.conteudo({ id: criada.dados.id, imagemId: imagem.id }, USUARIO);
    expect(conteudo).toBeInstanceOf(StreamableFile);
    expect(conteudo.getHeaders()).toMatchObject({ type: 'image/webp' });

    await rotas.remover({ id: criada.dados.id, imagemId: imagem.id }, USUARIO);
    expect(kit.imagens.imagens.size).toBe(0);
  });

  it('upload sem arquivo, com uso inválido ou campo a mais: erro de validação', async () => {
    const kit = montarLandings();
    const rotas = controlador(kit);
    const criada = await criarLanding(kit);
    const id = { id: criada.dados.id };
    await expect(rotas.enviar(id, { uso: 'LOGO' }, undefined, USUARIO)).rejects.toMatchObject({
      codigo: 'VALIDACAO_ENTRADA_INVALIDA',
      erros: [{ campo: 'arquivo' }],
    });
    await expect(rotas.enviar(id, { uso: 'FUNDO' }, ARQUIVO, USUARIO)).rejects.toMatchObject({
      codigo: 'VALIDACAO_ENTRADA_INVALIDA',
    });
    await expect(
      rotas.enviar(id, { uso: 'LOGO', extra: '1' }, ARQUIVO, USUARIO),
    ).rejects.toMatchObject({ codigo: 'VALIDACAO_ENTRADA_INVALIDA' });
  });

  it('prévia, publicação, renovação e histórico no formato do contrato', async () => {
    const kit = montarLandings();
    const rotas = controlador(kit);
    const criada = await criarLanding(kit, { slug: 'atlas' });
    const id = { id: criada.dados.id };

    const previa = await rotas.previa(id, USUARIO);
    expect(valido(previaLandingEsquema, previa)).toBe(true);
    expect(previa.url).toMatch(/^http:\/\/atlas\.lp\.localhost:3333\/\?previa=/);

    const publicada = await rotas.publicar(
      id,
      { prazoHoras: 24, cienteSemGarantia: true },
      USUARIO,
    );
    expect(publicada.landing.status).toBe('PUBLICADA');
    expect(publicada.publicacao).toMatchObject({
      tipo: 'PUBLICACAO',
      prazoHoras: 24,
      precoCentavos: 1500,
      venceEmAntes: null,
      criadoPorUsuarioId: USUARIO_ID,
    });
    expect(valido(resultadoPublicacaoEsquema, publicada)).toBe(true);

    kit.relogio.avancarSegundos(3600);
    const renovada = await rotas.renovar(id, { prazoHoras: 48 }, USUARIO);
    expect(renovada.publicacao).toMatchObject({ tipo: 'RENOVACAO', precoCentavos: 2000 });
    expect(renovada.publicacao.venceEmAntes).toBe(publicada.landing.venceEm);

    const historico = await rotas.publicacoes(id, USUARIO);
    expect(historico.itens.map((item) => item.tipo)).toEqual(['RENOVACAO', 'PUBLICACAO']);
    expect(valido(publicacoesLandingEsquema, historico)).toBe(true);
  });

  it('sem organização ativa: LANDING_SEM_ORGANIZACAO_ATIVA', () => {
    expect(() => organizacaoAtiva({ ...USUARIO, organizacaoId: null })).toThrow(
      expect.objectContaining({ codigo: 'LANDING_SEM_ORGANIZACAO_ATIVA' }),
    );
  });
});

describe('esquemas de entrada das landings (RF02, RF26)', () => {
  it('campo desconhecido é recusado em todos os níveis', () => {
    expect(valido(criarLandingEsquema, { nome: 'Site', extra: 1 })).toBe(false);
    expect(
      valido(criarLandingEsquema, {
        nome: 'Site',
        dados: { empresa: { nomeEmpresa: 'Atlas', html: '<b>' } },
      }),
    ).toBe(false);
    expect(valido(atualizarLandingEsquema, { dados: { outra: {} } })).toBe(false);
    expect(valido(publicarLandingEsquema, { prazoHoras: 24, cienteSemGarantia: true, x: 1 })).toBe(
      false,
    );
    expect(valido(enviarImagemEsquema, { uso: 'GALERIA' })).toBe(true);
  });

  it('site só https sem credenciais; javascript:, http e data: recusados', () => {
    const site = (url: string) =>
      valido(atualizarLandingEsquema, { dados: { contato: { redesSociais: { site: url } } } });
    expect(site('https://atlas.com.br')).toBe(true);
    expect(site('javascript:alert(1)')).toBe(false);
    expect(site('http://atlas.com.br')).toBe(false);
    expect(site('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(site('https://usuario:senha@atlas.com.br')).toBe(false);
    expect(site('https://localhost')).toBe(false);
    expect(site('https://atlas.com.br/ a')).toBe(false);
    expect(site('não é url')).toBe(false);
  });

  it('texto de uma linha recusa quebra e caractere de controle; multilinha aceita parágrafos', () => {
    const nome = (texto: string) => valido(criarLandingEsquema, { nome: texto });
    expect(nome('Atlas Digital')).toBe(true);
    expect(nome('Atlas\nDigital')).toBe(false);
    expect(nome('Atlas\u0000')).toBe(false);
    expect(nome('Atlas Digital')).toBe(false);
    expect(nome('A')).toBe(false);

    const sobre = (texto: string) =>
      valido(atualizarLandingEsquema, { dados: { institucional: { sobre: texto } } });
    expect(sobre('Primeiro\r\n\r\nSegundo')).toBe(true);
    expect(sobre('Com\u0007sino')).toBe(false);
    expect(sobre('x'.repeat(3001))).toBe(false);
  });

  it('CNPJ com dígitos conferidos, UF da lista, ano não futuro, cor #RRGGBB e galeria sem repetição', () => {
    const empresa = (dados: Record<string, unknown>) =>
      valido(atualizarLandingEsquema, { dados: { empresa: dados } });
    expect(empresa({ cnpj: '11222333000181' })).toBe(true);
    expect(empresa({ cnpj: '11222333000182' })).toBe(false);
    expect(empresa({ cnpj: '11.222.333/0001-81' })).toBe(false);
    expect(empresa({ anoFundacao: new Date().getUTCFullYear() + 1 })).toBe(false);
    expect(empresa({ anoFundacao: 2015 })).toBe(true);
    expect(empresa({ razaoSocial: '' })).toBe(true);

    expect(valido(atualizarLandingEsquema, { dados: { contato: { uf: 'XX' } } })).toBe(false);
    expect(valido(atualizarLandingEsquema, { dados: { contato: { whatsapp: '+55 11 9' } } })).toBe(
      false,
    );
    expect(
      valido(atualizarLandingEsquema, {
        dados: { contato: { redesSociais: { instagram: '@atlas' } } },
      }),
    ).toBe(false);

    const visual = (dados: Record<string, unknown>) =>
      valido(atualizarLandingEsquema, {
        dados: {
          identidadeVisual: {
            modelo: 'MODERNO',
            corPrincipal: '#1A7F5A',
            estilo: 'CLARO',
            ...dados,
          },
        },
      });
    expect(visual({})).toBe(true);
    expect(visual({ corPrincipal: 'red' })).toBe(false);
    expect(visual({ corPrincipal: '#123456;}' })).toBe(false);
    const id = '0193a3f2-0000-7000-8000-00000000c001';
    expect(visual({ galeriaImagemIds: [id, id] })).toBe(false);
  });

  it('dados completos passam no esquema do jsonb; listagem com padrão e limites', () => {
    expect(valido(dadosLandingEsquema, dadosCompletos())).toBe(true);
    expect(listarLandingsEsquema.parse({})).toEqual({ pagina: 1, tamanho: 20 });
    expect(valido(listarLandingsEsquema, { tamanho: '101' })).toBe(false);
    expect(valido(listarLandingsEsquema, { status: 'OUTRO' })).toBe(false);
  });
});

describe('UploadImagemInterceptor (RNF03)', () => {
  const config = {
    get: () => 5_242_880,
  } as unknown as ConfigService<Ambiente, true>;
  const contexto = {} as ExecutionContext;
  const proximo: CallHandler = { handle: () => of('ok') };

  function comInterno(intercept: () => Promise<unknown>) {
    const interceptor = new UploadImagemInterceptor(config);
    Object.assign(interceptor, { interno: { intercept } });
    return interceptor;
  }

  it('acima do limite vira LANDING_IMAGEM_GRANDE_DEMAIS', async () => {
    const interceptor = comInterno(() => Promise.reject(new PayloadTooLargeException()));
    await expect(interceptor.intercept(contexto, proximo)).rejects.toMatchObject({
      codigo: 'LANDING_IMAGEM_GRANDE_DEMAIS',
    });
  });

  it('outros erros do multer seguem como estão; sucesso passa adiante', async () => {
    const erro = new BadRequestException('Unexpected field');
    await expect(comInterno(() => Promise.reject(erro)).intercept(contexto, proximo)).rejects.toBe(
      erro,
    );
    const resultado = of('seguiu');
    await expect(
      comInterno(() => Promise.resolve(resultado)).intercept(contexto, proximo),
    ).resolves.toBe(resultado);
  });
});
