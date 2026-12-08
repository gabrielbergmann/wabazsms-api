import { describe, expect, it } from '@jest/globals';
import {
  criarLanding,
  montarLandings,
  ORGANIZACAO_ID,
  OUTRA_ORGANIZACAO_ID,
  publicarLanding,
} from '../../../../../test/falsos/landings';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';

async function codigoDe(acao: () => Promise<unknown>): Promise<string> {
  try {
    await acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

describe('landings pela plataforma (spec 010, RF23)', () => {
  it('lista todas as organizações com filtros de organização, status e slug', async () => {
    const kit = montarLandings();
    await publicarLanding(kit, 24, 'atlas-loja');
    await criarLanding(kit, { slug: 'bravo', organizacaoId: OUTRA_ORGANIZACAO_ID });

    const todas = await kit.listarPlataforma.executar({ pagina: 1, tamanho: 20 });
    expect(todas.total).toBe(2);
    const daOutra = await kit.listarPlataforma.executar({
      organizacaoId: OUTRA_ORGANIZACAO_ID,
      pagina: 1,
      tamanho: 20,
    });
    expect(daOutra.itens.map((visao) => visao.dados.slug)).toEqual(['bravo']);
    const publicadas = await kit.listarPlataforma.executar({
      status: 'PUBLICADA',
      pagina: 1,
      tamanho: 20,
    });
    expect(publicadas.itens.map((visao) => visao.dados.organizacaoId)).toEqual([ORGANIZACAO_ID]);
    const porSlug = await kit.listarPlataforma.executar({ slug: 'ATLAS', pagina: 1, tamanho: 20 });
    expect(porSlug).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });
  });

  it('detalha com publicações e URL; inexistente: LANDING_NAO_ENCONTRADA; conta por organização', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24, 'atlas');
    const detalhe = await kit.obterPlataforma.executar({ landingId: landing.dados.id });
    expect(detalhe.landing.url).not.toBeNull();
    expect(detalhe.publicacoes).toHaveLength(1);
    expect(await codigoDe(() => kit.obterPlataforma.executar({ landingId: 'nao-existe' }))).toBe(
      'LANDING_NAO_ENCONTRADA',
    );
    expect(await kit.contarDaOrganizacao.executar(ORGANIZACAO_ID)).toBe(1);
    expect(await kit.contarDaOrganizacao.executar(OUTRA_ORGANIZACAO_ID)).toBe(0);
  });
});
