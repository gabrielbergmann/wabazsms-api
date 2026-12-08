import { describe, expect, it } from '@jest/globals';
import {
  criarLanding,
  type KitLandings,
  montarLandings,
  ORGANIZACAO_ID,
  publicarLanding,
} from '../../../../test/falsos/landings';
import { LandingPublicaControlador, RESPOSTA_INDISPONIVEL } from './landing-publica.controlador';

// RF25 a RF29 pelo controlador do host público, com os casos de uso reais sobre falsos.

const ID_QUALQUER = '0193a3f2-0000-7000-8000-00000000ffff';

function montar() {
  const kit = montarLandings();
  return { kit, controlador: new LandingPublicaControlador(kit.resolver, kit.conteudoImagem) };
}

async function enviarLogo(kit: KitLandings, landingId: string) {
  return kit.enviarImagem.executar({
    organizacaoId: ORGANIZACAO_ID,
    landingId,
    uso: 'LOGO',
    conteudo: Buffer.from('imagem'),
  });
}

describe('LandingPublicaControlador', () => {
  it('serve página, privacidade, termos e estilo de landing publicada', async () => {
    const { kit, controlador } = montar();
    await publicarLanding(kit, 24, 'atlas');

    const pagina = await controlador.atender({ slug: 'atlas', caminho: '/' });
    expect(pagina).toMatchObject({ status: 200, tipo: 'PAGINA', previa: false });
    expect(pagina.tipoConteudo).toBe('text/html; charset=utf-8');
    expect(String(pagina.corpo)).toContain('Atlas Comunicação Digital');

    const privacidade = await controlador.atender({ slug: 'atlas', caminho: '/privacidade' });
    expect(String(privacidade.corpo)).toContain('Política de Privacidade');
    const termos = await controlador.atender({ slug: 'atlas', caminho: '/termos' });
    expect(String(termos.corpo)).toContain('Termos de Uso');

    const estilo = await controlador.atender({ slug: 'atlas', caminho: '/estilo.css' });
    expect(estilo).toMatchObject({
      status: 200,
      tipo: 'ESTILO',
      tipoConteudo: 'text/css; charset=utf-8',
    });
  });

  it('caminho desconhecido, slug inexistente ou landing fora do ar: 404 genérico', async () => {
    const { kit, controlador } = montar();
    await criarLanding(kit, { slug: 'rascunho' });
    await publicarLanding(kit, 24, 'atlas');

    expect(await controlador.atender({ slug: 'atlas', caminho: '/admin' })).toBe(
      RESPOSTA_INDISPONIVEL,
    );
    expect(await controlador.atender({ slug: 'nao-existe', caminho: '/' })).toBe(
      RESPOSTA_INDISPONIVEL,
    );
    expect(await controlador.atender({ slug: 'rascunho', caminho: '/' })).toBe(
      RESPOSTA_INDISPONIVEL,
    );
    kit.relogio.avancarSegundos(25 * 3600);
    expect(await controlador.atender({ slug: 'atlas', caminho: '/' })).toBe(RESPOSTA_INDISPONIVEL);
  });

  it('organização bloqueada: 404 genérico (RF28)', async () => {
    const { kit, controlador } = montar();
    await publicarLanding(kit, 24, 'atlas');
    kit.situacao.bloqueadas.add(ORGANIZACAO_ID);
    expect(await controlador.atender({ slug: 'atlas', caminho: '/' })).toBe(RESPOSTA_INDISPONIVEL);
  });

  it('imagem da landing em WebP; id de outra landing ou sem objeto vira 404', async () => {
    const { kit, controlador } = montar();
    const { landing } = await publicarLanding(kit, 24, 'atlas');
    const logo = await enviarLogo(kit, landing.dados.id);

    const imagem = await controlador.atender({
      slug: 'atlas',
      caminho: `/imagens/${logo.id}.webp`,
    });
    expect(imagem).toMatchObject({ status: 200, tipo: 'IMAGEM', tipoConteudo: 'image/webp' });
    expect(Buffer.isBuffer(imagem.corpo)).toBe(true);

    expect(
      await controlador.atender({ slug: 'atlas', caminho: `/imagens/${ID_QUALQUER}.webp` }),
    ).toBe(RESPOSTA_INDISPONIVEL);
    expect(await controlador.atender({ slug: 'atlas', caminho: `/imagens/${logo.id}.png` })).toBe(
      RESPOSTA_INDISPONIVEL,
    );

    kit.armazenamento.objetos.clear();
    expect(await controlador.atender({ slug: 'atlas', caminho: `/imagens/${logo.id}.webp` })).toBe(
      RESPOSTA_INDISPONIVEL,
    );
  });

  it('falha do armazenamento ao ler a imagem sobe (o middleware responde 503)', async () => {
    const { kit, controlador } = montar();
    const { landing } = await publicarLanding(kit, 24, 'atlas');
    const logo = await enviarLogo(kit, landing.dados.id);
    kit.armazenamento.erroLer = new Error('s3 fora');
    await expect(
      controlador.atender({ slug: 'atlas', caminho: `/imagens/${logo.id}.webp` }),
    ).rejects.toMatchObject({ codigo: 'LANDING_ARMAZENAMENTO_INDISPONIVEL' });
  });

  it('prévia: rascunho servido com token válido, marcado como prévia e com o token nos links', async () => {
    const { kit, controlador } = montar();
    const criada = await criarLanding(kit, { slug: 'atlas' });
    const { url } = await kit.previa.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
    });
    const token = new URL(url).searchParams.get('previa') ?? '';

    const pagina = await controlador.atender({ slug: 'atlas', caminho: '/', tokenPrevia: token });
    expect(pagina).toMatchObject({ status: 200, previa: true });
    expect(String(pagina.corpo)).toContain(`/estilo.css?previa=${token}`);

    const estilo = await controlador.atender({
      slug: 'atlas',
      caminho: '/estilo.css',
      tokenPrevia: token,
    });
    expect(estilo.previa).toBe(true);

    expect(
      await controlador.atender({ slug: 'atlas', caminho: '/', tokenPrevia: 'invalido' }),
    ).toBe(RESPOSTA_INDISPONIVEL);
    kit.tokens.expirar(token);
    expect(await controlador.atender({ slug: 'atlas', caminho: '/', tokenPrevia: token })).toBe(
      RESPOSTA_INDISPONIVEL,
    );
  });

  it('token inválido numa landing publicada é ignorado (versão pública, sem token nos links)', async () => {
    const { kit, controlador } = montar();
    await publicarLanding(kit, 24, 'atlas');
    const pagina = await controlador.atender({ slug: 'atlas', caminho: '/', tokenPrevia: 'x' });
    expect(pagina.previa).toBe(false);
    expect(String(pagina.corpo)).not.toContain('previa=');
  });
});
