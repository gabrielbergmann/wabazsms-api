import { describe, expect, it } from '@jest/globals';
import {
  ADMIN_PLATAFORMA_ID,
  criarLanding,
  dadosCompletos,
  montarLandings,
  ORGANIZACAO_ID,
  OUTRA_ORGANIZACAO_ID,
  publicarLanding,
  USUARIO_ID,
} from '../../../../../test/falsos/landings';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { LandingErros } from '../../dominio/landing.erros';
import { urlLanding } from '../opcoes-landings';

async function codigoDe(acao: () => Promise<unknown>): Promise<string> {
  try {
    await acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

const IMAGEM = Buffer.from('png');

describe('CriarLanding (RF01)', () => {
  it('cria RASCUNHO com slug do nome da empresa e sufixo numerico se ja existir', async () => {
    const kit = montarLandings();
    const primeira = await criarLanding(kit);
    expect(primeira).toMatchObject({
      status: 'RASCUNHO',
      slugEditavel: true,
      url: 'http://atlas-comunicacao-digital.lp.localhost:3333',
      pendencias: [],
      imagens: [],
      renovavelAte: null,
    });
    expect(primeira.dados).toMatchObject({ slug: 'atlas-comunicacao-digital', nome: 'Site Atlas' });
    const segunda = await criarLanding(kit);
    expect(segunda.dados.slug).toBe('atlas-comunicacao-digital-2');
  });

  it('sem nome da empresa usa o nome da landing; slug informado precisa estar livre', async () => {
    const kit = montarLandings();
    const rascunho = await criarLanding(kit, { nome: 'Ótica Brasil', completa: false });
    expect(rascunho.dados.slug).toBe('otica-brasil');
    expect(rascunho.pendencias.map((p) => p.campo)).toContain('empresa.nomeEmpresa');
    const vazio = await kit.criar.executar({
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: USUARIO_ID,
      nome: 'Outra',
      dados: { empresa: { nomeEmpresa: '  ' } },
    });
    expect(vazio.dados.slug).toBe('outra');

    const escolhido = await criarLanding(kit, { slug: 'minha-loja' });
    expect(escolhido.dados.slug).toBe('minha-loja');
    expect(await codigoDe(() => criarLanding(kit, { slug: 'minha-loja' }))).toBe(
      'LANDING_SLUG_INDISPONIVEL',
    );
    expect(await codigoDe(() => criarLanding(kit, { slug: 'admin' }))).toBe(
      'LANDING_SLUG_INDISPONIVEL',
    );
    expect(await codigoDe(() => criarLanding(kit, { slug: 'xn--abc' }))).toBe(
      'LANDING_SLUG_INVALIDO',
    );
  });

  it('desiste do slug automatico depois das tentativas', async () => {
    const kit = montarLandings({ maximoPorOrganizacao: 100 });
    kit.landings.slugEmUso = () => Promise.resolve(true);
    expect(await codigoDe(() => criarLanding(kit))).toBe('LANDING_SLUG_INDISPONIVEL');
  });

  it('respeita o limite de landings nao apagadas por organizacao', async () => {
    const kit = montarLandings({ maximoPorOrganizacao: 2 });
    await criarLanding(kit);
    const segunda = await criarLanding(kit);
    expect(await codigoDe(() => criarLanding(kit))).toBe('LANDING_LIMITE_ORGANIZACAO');
    await kit.excluir.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: segunda.dados.id,
      usuarioId: USUARIO_ID,
    });
    await criarLanding(kit);
    await criarLanding(kit, { organizacaoId: OUTRA_ORGANIZACAO_ID });
  });

  it('identidade visual nao pode citar imagem na criacao', async () => {
    const kit = montarLandings();
    const dados = dadosCompletos();
    dados.identidadeVisual.logoImagemId = 'qualquer';
    expect(
      await codigoDe(() =>
        kit.criar.executar({
          organizacaoId: ORGANIZACAO_ID,
          usuarioId: USUARIO_ID,
          nome: 'x',
          dados,
        }),
      ),
    ).toBe('LANDING_IMAGEM_NAO_ENCONTRADA');
  });
});

describe('AtualizarLanding, ObterLanding, ListarLandings (RF03 a RF05, RF08)', () => {
  it('RF03: PATCH so com contato mantem empresa e devolve pendencias', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const atualizada = await kit.atualizar.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      nome: 'Novo nome',
      dados: { contato: { email: 'novo@atlas.com.br' } },
    });
    expect(atualizada.dados.dados.empresa).toEqual(criada.dados.dados.empresa);
    expect(atualizada.dados.nome).toBe('Novo nome');
    expect(atualizada.pendencias.map((p) => p.campo)).toEqual([
      'contato.whatsapp',
      'contato.endereco',
      'contato.cidade',
      'contato.uf',
    ]);
    expect(kit.landings.bloqueios).toContain(criada.dados.id);
  });

  it('RF04, RF05: slug livre antes da publicacao; depois, 422', async () => {
    const kit = montarLandings();
    const outra = await criarLanding(kit, { slug: 'ocupado' });
    const criada = await criarLanding(kit);
    const id = criada.dados.id;
    const trocar = (slug: string) =>
      kit.atualizar.executar({ organizacaoId: ORGANIZACAO_ID, landingId: id, slug });
    expect(await codigoDe(() => trocar(outra.dados.slug ?? ''))).toBe('LANDING_SLUG_INDISPONIVEL');
    expect(await codigoDe(() => trocar('ab'))).toBe('LANDING_SLUG_INVALIDO');
    expect((await trocar('atlas')).url).toBe('http://atlas.lp.localhost:3333');
    expect((await trocar('atlas')).dados.slug).toBe('atlas');
    await kit.publicar.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: id,
      prazoHoras: 24,
      cienteSemGarantia: true,
      usuarioId: USUARIO_ID,
    });
    expect(await codigoDe(() => trocar('atlas-novo'))).toBe('LANDING_SLUG_NAO_EDITAVEL');
  });

  it('identidade visual so cita imagens da landing', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const imagem = await kit.enviarImagem.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      uso: 'GALERIA',
      conteudo: IMAGEM,
    });
    const identidade = { ...criada.dados.dados.identidadeVisual, galeriaImagemIds: [imagem.id] };
    const ok = await kit.atualizar.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      dados: { identidadeVisual: identidade },
    });
    expect(ok.dados.dados.identidadeVisual.galeriaImagemIds).toEqual([imagem.id]);
    expect(
      await codigoDe(() =>
        kit.atualizar.executar({
          organizacaoId: ORGANIZACAO_ID,
          landingId: criada.dados.id,
          dados: { identidadeVisual: { ...identidade, logoImagemId: 'de-outra' } },
        }),
      ),
    ).toBe('LANDING_IMAGEM_NAO_ENCONTRADA');
  });

  it('RF08: landing de outra organizacao e 404; retirada recusa edicao', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    expect(
      await codigoDe(() =>
        kit.obter.executar({ organizacaoId: OUTRA_ORGANIZACAO_ID, landingId: criada.dados.id }),
      ),
    ).toBe('LANDING_NAO_ENCONTRADA');
    expect(
      await codigoDe(() =>
        kit.atualizar.executar({ organizacaoId: ORGANIZACAO_ID, landingId: 'nao-existe' }),
      ),
    ).toBe('LANDING_NAO_ENCONTRADA');
    await kit.retirar.executar({
      landingId: criada.dados.id,
      motivo: 'Golpe',
      usuarioId: ADMIN_PLATAFORMA_ID,
    });
    expect(
      await codigoDe(() =>
        kit.atualizar.executar({ organizacaoId: ORGANIZACAO_ID, landingId: criada.dados.id }),
      ),
    ).toBe('LANDING_EDICAO_NAO_PERMITIDA');
    const obtida = await kit.obter.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
    });
    expect(obtida.status).toBe('RETIRADA');
  });

  it('lista pelo status efetivo, sem as apagadas', async () => {
    const kit = montarLandings();
    const rascunho = await criarLanding(kit);
    kit.relogio.avancarSegundos(1);
    const publicada = await publicarLanding(kit);
    kit.relogio.avancarSegundos(1);
    const apagada = await criarLanding(kit);
    await kit.excluir.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: apagada.dados.id,
      usuarioId: USUARIO_ID,
    });
    const listar = (status?: 'RASCUNHO' | 'PUBLICADA' | 'VENCIDA') =>
      kit.listar.executar({
        organizacaoId: ORGANIZACAO_ID,
        ...(status === undefined ? {} : { status }),
        pagina: 1,
        tamanho: 20,
      });
    const todas = await listar();
    expect(todas.total).toBe(2);
    expect(todas.itens.map((item) => item.dados.id)).toEqual([
      publicada.landing.dados.id,
      rascunho.dados.id,
    ]);
    expect(todas).toMatchObject({ pagina: 1, tamanho: 20 });
    kit.relogio.avancarSegundos(24 * 3600);
    expect((await listar('VENCIDA')).itens.map((item) => item.status)).toEqual(['VENCIDA']);
    expect((await listar('PUBLICADA')).total).toBe(0);
    expect(kit.landings.ultimoFiltro?.agora).toEqual(kit.relogio.agora());
    kit.landings.linhas.clear();
    expect((await listar()).itens).toEqual([]);
  });

  it('obter de uma landing apagada devolve status APAGADA sem url', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    await kit.excluir.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      usuarioId: USUARIO_ID,
    });
    const obtida = await kit.obter.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
    });
    expect(obtida).toMatchObject({ status: 'APAGADA', url: null, pendencias: [] });
    expect(obtida.dados.nome).toBe('Site Atlas');
  });
});

describe('slug, catalogo, precos e textos legais (RF04, RF06, RF07)', () => {
  it('verifica disponibilidade com o motivo', async () => {
    const kit = montarLandings();
    await criarLanding(kit, { slug: 'atlas' });
    expect(await kit.verificarSlug.executar('atlas')).toEqual({
      disponivel: false,
      motivo: 'EM_USO',
    });
    expect(await kit.verificarSlug.executar('admin')).toEqual({
      disponivel: false,
      motivo: 'RESERVADO',
    });
    expect(await kit.verificarSlug.executar('-abc')).toEqual({
      disponivel: false,
      motivo: 'INVALIDO',
    });
    expect(await kit.verificarSlug.executar('livre')).toEqual({ disponivel: true, motivo: null });
  });

  it('catalogo visual e precos vigentes', async () => {
    const kit = montarLandings();
    expect(kit.modelos.executar().modelos).toHaveLength(3);
    const precos = await kit.listarPrecos.executar();
    expect(precos.map((p) => [p.prazoHoras, p.preco.centavos])).toEqual([
      [24, 1500n],
      [48, 2000n],
      [72, 2500n],
    ]);
  });

  it('RF07: textos padrao com o nome da empresa, sem gravar', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const textos = await kit.textosLegais.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
    });
    expect(textos.politicaPrivacidade).toContain('Atlas Comunicação Digital');
    expect(kit.landings.props(criada.dados.id).dados).toEqual(criada.dados.dados);
    const semEmpresa = await criarLanding(kit, { nome: 'Loja X', completa: false });
    const padrao = await kit.textosLegais.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: semEmpresa.dados.id,
    });
    expect(padrao.termosUso).toContain('Loja X');
  });

  it('DefinirPrecoLanding grava, remove e audita', async () => {
    const kit = montarLandings();
    const novo = await kit.definirPreco.executar({
      prazoHoras: 48,
      precoCentavos: 3000,
      usuarioId: ADMIN_PLATAFORMA_ID,
      ip: '10.0.0.9',
      rastreio: 'req-9',
    });
    expect(novo?.preco.centavos).toBe(3000n);
    expect(
      await kit.definirPreco.executar({
        prazoHoras: 48,
        precoCentavos: null,
        usuarioId: ADMIN_PLATAFORMA_ID,
      }),
    ).toBeNull();
    expect(await kit.precos.buscar(48)).toBeNull();
    expect(kit.auditoria.entradas.map((e) => e.dados)).toEqual([
      { prazoHoras: 48, anteriorCentavos: '2000', novoCentavos: '3000' },
      { prazoHoras: 48, anteriorCentavos: '3000', novoCentavos: null },
    ]);
    expect(kit.auditoria.entradas[0]).toMatchObject({
      acao: 'landings.preco_definido',
      ip: '10.0.0.9',
      rastreio: 'req-9',
    });
    expect(
      await codigoDe(() =>
        kit.definirPreco.executar({ prazoHoras: 12, precoCentavos: 100, usuarioId: 'x' }),
      ),
    ).toBe('LANDING_PRAZO_INVALIDO');
  });
});

describe('imagens (RF09 a RF11)', () => {
  it('grava WebP com chave gerada, logo substitui o anterior e galeria acumula', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const enviar = (uso: 'LOGO' | 'GALERIA') =>
      kit.enviarImagem.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        uso,
        conteudo: IMAGEM,
      });
    const logo1 = await enviar('LOGO');
    expect(logo1).toMatchObject({
      chaveObjeto: `landings/${criada.dados.id}/${logo1.id}.webp`,
      largura: 512,
      altura: 256,
      tamanhoBytes: Buffer.from('webp:png').length,
    });
    expect(kit.armazenamento.objetos.get(logo1.chaveObjeto)?.tipoConteudo).toBe('image/webp');
    const logo2 = await enviar('LOGO');
    expect(kit.armazenamento.removidos).toEqual([logo1.chaveObjeto]);
    const galeria = await enviar('GALERIA');
    const visao = await kit.obter.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
    });
    expect(visao.dados.dados.identidadeVisual).toMatchObject({
      logoImagemId: logo2.id,
      galeriaImagemIds: [galeria.id],
    });
    expect(visao.imagens.map((imagem) => imagem.id)).toEqual([logo2.id, galeria.id]);
    expect(
      await kit.conteudoImagem.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        imagemId: galeria.id,
      }),
    ).toEqual(Buffer.from('webp:png'));
  });

  it('RF10: setima imagem de galeria responde LANDING_IMAGEM_LIMITE sem processar', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const enviar = () =>
      kit.enviarImagem.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        uso: 'GALERIA',
        conteudo: IMAGEM,
      });
    for (let i = 0; i < 6; i += 1) await enviar();
    expect(await codigoDe(enviar)).toBe('LANDING_IMAGEM_LIMITE');
    expect(kit.processador.processadas).toHaveLength(6);
  });

  it('RF09: tamanho, processador e armazenamento recusam com o codigo do contrato', async () => {
    const kit = montarLandings({ imagemTamanhoMaximoBytes: 3 });
    const criada = await criarLanding(kit);
    const enviar = (conteudo = IMAGEM) =>
      kit.enviarImagem.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        uso: 'LOGO',
        conteudo,
      });
    expect(await codigoDe(() => enviar(Buffer.from('1234')))).toBe('LANDING_IMAGEM_GRANDE_DEMAIS');
    kit.processador.erro = LandingErros.imagemTipoInvalido();
    expect(await codigoDe(() => enviar())).toBe('LANDING_IMAGEM_TIPO_INVALIDO');
    kit.processador.erro = null;
    kit.armazenamento.erroGravar = new Error('S3 fora');
    expect(await codigoDe(() => enviar())).toBe('LANDING_ARMAZENAMENTO_INDISPONIVEL');
    expect(kit.imagens.imagens.size).toBe(0);
  });

  it('remove o objeto do S3 se a gravacao no banco falhar', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    kit.imagens.erroInserir = new Error('banco fora');
    await expect(
      kit.enviarImagem.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        uso: 'GALERIA',
        conteudo: IMAGEM,
      }),
    ).rejects.toThrow('banco fora');
    expect(kit.armazenamento.objetos.size).toBe(0);
    expect(kit.armazenamento.removidos).toHaveLength(1);
  });

  it('RF08: landing retirada recusa upload', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    await kit.retirar.executar({ landingId: criada.dados.id, motivo: 'Golpe', usuarioId: 'adm' });
    expect(
      await codigoDe(() =>
        kit.enviarImagem.executar({
          organizacaoId: ORGANIZACAO_ID,
          landingId: criada.dados.id,
          uso: 'LOGO',
          conteudo: IMAGEM,
        }),
      ),
    ).toBe('LANDING_EDICAO_NAO_PERMITIDA');
  });

  it('RF11: remover tira da identidade visual e apaga o objeto; falha no S3 so e logada', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const imagem = await kit.enviarImagem.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      uso: 'GALERIA',
      conteudo: IMAGEM,
    });
    const remover = (imagemId: string) =>
      kit.removerImagem.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        imagemId,
      });
    await remover(imagem.id);
    expect(kit.armazenamento.removidos).toEqual([imagem.chaveObjeto]);
    expect(kit.landings.props(criada.dados.id).dados.identidadeVisual.galeriaImagemIds).toEqual([]);
    expect(await codigoDe(() => remover(imagem.id))).toBe('LANDING_IMAGEM_NAO_ENCONTRADA');

    const outra = await kit.enviarImagem.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      uso: 'LOGO',
      conteudo: IMAGEM,
    });
    kit.armazenamento.erroRemover = new Error('S3 fora');
    await remover(outra.id);
    expect(kit.logger.erros).toHaveLength(1);
    expect(kit.imagens.imagens.size).toBe(0);
  });

  it('conteudo da imagem: inexistente, sumida do S3 ou S3 fora', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const imagem = await kit.enviarImagem.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      uso: 'LOGO',
      conteudo: IMAGEM,
    });
    const ler = (imagemId: string) =>
      kit.conteudoImagem.executar({ landingId: criada.dados.id, imagemId });
    expect(await codigoDe(() => ler('nao-existe'))).toBe('LANDING_IMAGEM_NAO_ENCONTRADA');
    kit.armazenamento.erroLer = new Error('S3 fora');
    expect(await codigoDe(() => ler(imagem.id))).toBe('LANDING_ARMAZENAMENTO_INDISPONIVEL');
    kit.armazenamento.erroLer = null;
    kit.armazenamento.objetos.clear();
    expect(await codigoDe(() => ler(imagem.id))).toBe('LANDING_IMAGEM_NAO_ENCONTRADA');
  });
});

describe('previa (RF12)', () => {
  it('gera url no dominio das landings com token e validade', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit, { slug: 'atlas' });
    const previa = await kit.previa.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
    });
    expect(previa.url).toBe(`${urlLanding(kit.opcoes, 'atlas')}/?previa=token-1`);
    expect(previa.expiraEm).toEqual(new Date(kit.relogio.agora().getTime() + 1_800_000));
    expect(kit.tokens.tokens.get('token-1')).toEqual({
      landingId: criada.dados.id,
      slug: 'atlas',
      validadeSegundos: 1800,
    });
  });

  it('landing apagada ou retirada nao tem previa', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    await kit.excluir.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      usuarioId: USUARIO_ID,
    });
    expect(
      await codigoDe(() =>
        kit.previa.executar({ organizacaoId: ORGANIZACAO_ID, landingId: criada.dados.id }),
      ),
    ).toBe('LANDING_EDICAO_NAO_PERMITIDA');
  });
});
