import { describe, expect, it } from '@jest/globals';
import {
  ADMIN_PLATAFORMA_ID,
  criarLanding,
  montarLandings,
  ORGANIZACAO_ID,
  publicarLanding,
  USUARIO_ID,
} from '../../../../../test/falsos/landings';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';

const HORA = 3_600_000;
const DIA = 24 * HORA;

async function codigoDe(acao: () => Promise<unknown>): Promise<string> {
  try {
    await acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

describe('PublicarLanding (RF13 a RF17)', () => {
  it('RF13: cobra 1500, grava a publicacao, PUBLICADA com venceEm = agora + 24 h e agenda', async () => {
    const kit = montarLandings();
    const agora = kit.relogio.agora();
    const { landing, publicacao } = await publicarLanding(kit, 24);
    const venceEm = new Date(agora.getTime() + DIA);
    expect(landing).toMatchObject({ status: 'PUBLICADA', slugEditavel: false });
    expect(landing.dados).toMatchObject({ venceEm, publicadaPrimeiraVezEm: agora });
    expect(publicacao).toMatchObject({
      tipo: 'PUBLICACAO',
      prazoHoras: 24,
      venceEmAntes: null,
      venceEmDepois: venceEm,
      cienteSemGarantiaEm: agora,
      criadoPorUsuarioId: USUARIO_ID,
    });
    expect(publicacao.preco.centavos).toBe(1500n);
    expect(kit.carteira.cobrancas).toEqual([
      {
        organizacaoId: ORGANIZACAO_ID,
        publicacaoId: publicacao.id,
        valor: publicacao.preco,
        usuarioId: USUARIO_ID,
        descricao: 'Publicação da landing atlas-comunicacao-digital por 24 h',
      },
    ]);
    expect(kit.publicacoes.publicacoes).toEqual([publicacao]);
    expect(kit.agendador.vencimentos).toEqual([{ landingId: landing.dados.id, venceEm }]);
    expect(kit.agendador.avisos).toEqual([
      {
        landingId: landing.dados.id,
        venceEm,
        avisarEm: new Date(venceEm.getTime() - 6 * HORA),
      },
    ]);
    expect(kit.auditoria.entradas).toEqual([
      {
        acao: 'landing.publicada',
        atorTipo: 'USUARIO',
        atorId: USUARIO_ID,
        organizacaoId: ORGANIZACAO_ID,
        recursoTipo: 'landing',
        recursoId: landing.dados.id,
        ip: '10.0.0.1',
        rastreio: 'req-1',
        dados: {
          publicacaoId: publicacao.id,
          prazoHoras: 24,
          valorCentavos: '1500',
          venceEm: venceEm.toISOString(),
        },
      },
    ]);
    expect(
      await kit.listarPublicacoes.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: landing.dados.id,
      }),
    ).toEqual([publicacao]);
  });

  it('RF13: exige o aviso, prazo valido e RASCUNHO', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    const publicar = (prazoHoras: number, cienteSemGarantia = true) =>
      kit.publicar.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        prazoHoras,
        cienteSemGarantia,
        usuarioId: USUARIO_ID,
      });
    expect(await codigoDe(() => publicar(24, false))).toBe('LANDING_AVISO_NAO_CONFIRMADO');
    expect(await codigoDe(() => publicar(36))).toBe('LANDING_PRAZO_INVALIDO');
    await publicar(72);
    expect(await codigoDe(() => publicar(24))).toBe('LANDING_JA_PUBLICADA');
    expect(kit.carteira.cobrancas).toHaveLength(1);
  });

  it('RF15: incompleta responde LANDING_INCOMPLETA com os campos, sem cobrar', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    await kit.atualizar.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      dados: { institucional: { sobre: 'x', servicos: [] } },
    });
    try {
      await kit.publicar.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: criada.dados.id,
        prazoHoras: 24,
        cienteSemGarantia: true,
        usuarioId: USUARIO_ID,
      });
      throw new Error('deveria recusar');
    } catch (erro) {
      expect(erro).toBeInstanceOf(ErroDominio);
      expect((erro as ErroDominio).codigo).toBe('LANDING_INCOMPLETA');
      expect((erro as ErroDominio).erros?.map((e) => e.campo)).toEqual(['institucional.servicos']);
    }
    expect(kit.carteira.cobrancas).toEqual([]);
  });

  it('RF16: sem saldo, CARTEIRA_SALDO_INSUFICIENTE e a landing continua RASCUNHO', async () => {
    const kit = montarLandings();
    kit.carteira.saldoCentavos = 1000n;
    const criada = await criarLanding(kit);
    expect(
      await codigoDe(() =>
        kit.publicar.executar({
          organizacaoId: ORGANIZACAO_ID,
          landingId: criada.dados.id,
          prazoHoras: 24,
          cienteSemGarantia: true,
          usuarioId: USUARIO_ID,
        }),
      ),
    ).toBe('CARTEIRA_SALDO_INSUFICIENTE');
    expect(kit.landings.props(criada.dados.id).status).toBe('RASCUNHO');
    expect(kit.publicacoes.publicacoes).toEqual([]);
    expect(kit.agendador.vencimentos).toEqual([]);
  });

  it('RF17: prazo sem preco responde LANDING_PRECO_INDISPONIVEL', async () => {
    const kit = montarLandings();
    await kit.precos.remover(48);
    const criada = await criarLanding(kit);
    expect(
      await codigoDe(() =>
        kit.publicar.executar({
          organizacaoId: ORGANIZACAO_ID,
          landingId: criada.dados.id,
          prazoHoras: 48,
          cienteSemGarantia: true,
          usuarioId: USUARIO_ID,
        }),
      ),
    ).toBe('LANDING_PRECO_INDISPONIVEL');
  });
});

describe('RenovarLanding (RF18, RF19)', () => {
  const renovar = (kit: ReturnType<typeof montarLandings>, landingId: string, prazoHoras = 48) =>
    kit.renovar.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId,
      prazoHoras,
      usuarioId: USUARIO_ID,
    });

  it('publicada que vence em 10 h: venceEm = vencimento atual + 48 h', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const venceEm = landing.dados.venceEm ?? new Date(0);
    kit.relogio.avancarSegundos(14 * 3600);
    const renovada = await renovar(kit, landing.dados.id);
    expect(renovada.landing.dados.venceEm).toEqual(new Date(venceEm.getTime() + 48 * HORA));
    expect(renovada.publicacao).toMatchObject({
      tipo: 'RENOVACAO',
      venceEmAntes: venceEm,
      cienteSemGarantiaEm: null,
    });
    expect(renovada.publicacao.preco.centavos).toBe(2000n);
    expect(kit.auditoria.entradas.map((e) => e.acao)).toEqual([
      'landing.publicada',
      'landing.renovada',
    ]);
  });

  it('vencida ha 2 dias: venceEm = agora + 48 h; ha 8 dias: fora do prazo sem cobrar', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    kit.relogio.avancarSegundos(3 * 24 * 3600);
    const vencida = await kit.obter.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: landing.dados.id,
    });
    expect(vencida.status).toBe('VENCIDA');
    expect(vencida.renovavelAte).toEqual(
      new Date((landing.dados.venceEm ?? new Date(0)).getTime() + 7 * DIA),
    );
    const renovada = await renovar(kit, landing.dados.id);
    expect(renovada.landing.dados.venceEm).toEqual(
      new Date(kit.relogio.agora().getTime() + 48 * HORA),
    );

    const outro = montarLandings();
    const antiga = await publicarLanding(outro, 24);
    outro.relogio.avancarSegundos(9 * 24 * 3600);
    expect(await codigoDe(() => renovar(outro, antiga.landing.dados.id))).toBe(
      'LANDING_RENOVACAO_FORA_DO_PRAZO',
    );
    expect(outro.carteira.cobrancas).toHaveLength(1);
  });

  it('RF19: RASCUNHO e RETIRADA nao renovam', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit);
    expect(await codigoDe(() => renovar(kit, criada.dados.id))).toBe(
      'LANDING_RENOVACAO_NAO_PERMITIDA',
    );
    const { landing } = await publicarLanding(kit);
    await kit.retirar.executar({
      landingId: landing.dados.id,
      motivo: 'Golpe',
      usuarioId: ADMIN_PLATAFORMA_ID,
    });
    expect(await codigoDe(() => renovar(kit, landing.dados.id))).toBe(
      'LANDING_RENOVACAO_NAO_PERMITIDA',
    );
  });
});

describe('vencimento, aviso e limpeza (RF20 a RF22)', () => {
  it('RF21: o job grava VENCIDA; vencimento antigo (renovada) nao tem efeito', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const id = landing.dados.id;
    const venceEm = landing.dados.venceEm ?? new Date(0);
    expect(await kit.vencer.executar({ landingId: 'nao-existe' })).toBe(false);
    expect(await kit.vencer.executar({ landingId: id, venceEm })).toBe(false);
    kit.relogio.avancarSegundos(24 * 3600);
    expect(await kit.vencer.executar({ landingId: id, venceEm })).toBe(true);
    expect(kit.landings.props(id)).toMatchObject({ status: 'VENCIDA', vencidaEm: venceEm });
  });

  it('RF20: uma notificacao por vencimento; depois de renovar, o aviso antigo nao notifica', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const id = landing.dados.id;
    const venceEm = landing.dados.venceEm ?? new Date(0);
    expect(await kit.avisar.executar({ landingId: 'nao-existe' })).toBe(false);
    kit.relogio.avancarSegundos(18 * 3600);
    expect(await kit.avisar.executar({ landingId: id, venceEm })).toBe(true);
    expect(await kit.avisar.executar({ landingId: id, venceEm })).toBe(false);
    expect(kit.notificador.avisos).toEqual([
      {
        organizacaoId: ORGANIZACAO_ID,
        landingId: id,
        nome: 'Site Atlas',
        venceEm,
        publicadorId: USUARIO_ID,
      },
    ]);
    await kit.renovar.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: id,
      prazoHoras: 24,
      usuarioId: USUARIO_ID,
    });
    expect(await kit.avisar.executar({ landingId: id, venceEm })).toBe(false);
    expect(kit.notificador.avisos).toHaveLength(1);
  });

  it('varredura vence e avisa o que os jobs perderam; erro numa landing nao para as outras', async () => {
    const kit = montarLandings();
    const primeira = await publicarLanding(kit, 24);
    kit.relogio.avancarSegundos(1);
    const segunda = await publicarLanding(kit, 48);
    expect(await kit.varrer.executar()).toEqual({ vencidas: 0, avisadas: 0 });
    kit.relogio.avancarSegundos(24 * 3600);
    expect(await kit.varrer.executar()).toEqual({ vencidas: 1, avisadas: 0 });
    expect(kit.landings.props(primeira.landing.dados.id).status).toBe('VENCIDA');
    kit.relogio.avancarSegundos(19 * 3600);
    expect(await kit.varrer.executar()).toEqual({ vencidas: 0, avisadas: 1 });
    expect(kit.notificador.avisos.map((a) => a.landingId)).toEqual([segunda.landing.dados.id]);

    kit.relogio.avancarSegundos(6 * 3600);
    kit.landings.erroSalvar = new Error('banco fora');
    expect(await kit.varrer.executar()).toEqual({ vencidas: 0, avisadas: 0 });
    expect(kit.logger.erros).toHaveLength(1);
  });

  it('RF22: vencida ha 31 dias perde conteudo, imagens e slug; publicacoes ficam', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const id = landing.dados.id;
    const imagem = await kit.enviarImagem.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: id,
      uso: 'LOGO',
      conteudo: Buffer.from('png'),
    });
    const retirada = await publicarLanding(kit, 24);
    await kit.retirar.executar({
      landingId: retirada.landing.dados.id,
      motivo: 'Golpe',
      usuarioId: ADMIN_PLATAFORMA_ID,
    });
    kit.relogio.avancarSegundos(24 * 3600);
    await kit.vencer.executar({ landingId: id });
    kit.relogio.avancarSegundos(30 * 24 * 3600);
    expect(await kit.apagarVencidas.executar()).toBe(1);
    kit.relogio.avancarSegundos(24 * 3600);
    expect(await kit.apagarVencidas.executar()).toBe(1);
    expect(kit.landings.props(id)).toMatchObject({ status: 'APAGADA', slug: null });
    expect(kit.landings.props(id).dados.empresa).toEqual({});
    expect(kit.armazenamento.removidos).toEqual([imagem.chaveObjeto]);
    expect(kit.imagens.imagens.size).toBe(0);
    expect(kit.publicacoes.publicacoes).toHaveLength(2);
    expect(await kit.apagarVencidas.executar()).toBe(0);
  });

  it('RF22: limpeza em lotes e sem repetir para sempre o que falha', async () => {
    const kit = montarLandings({ maximoPorOrganizacao: 300 });
    for (let i = 0; i < 101; i += 1) {
      const criada = await criarLanding(kit, { slug: `lote-${String(i)}` });
      kit.landings.gravar({
        ...kit.landings.props(criada.dados.id),
        venceEm: new Date(0),
        status: 'VENCIDA',
        vencidaEm: new Date(0),
      });
    }
    expect(await kit.apagarVencidas.executar()).toBe(101);

    const falha = montarLandings({ maximoPorOrganizacao: 300 });
    for (let i = 0; i < 100; i += 1) {
      const criada = await criarLanding(falha, { slug: `lote-${String(i)}` });
      falha.landings.gravar({
        ...falha.landings.props(criada.dados.id),
        venceEm: new Date(0),
        status: 'VENCIDA',
        vencidaEm: new Date(0),
      });
    }
    falha.landings.erroSalvar = new Error('banco fora');
    expect(await falha.apagarVencidas.executar()).toBe(0);
    expect(falha.logger.erros).toHaveLength(100);
  });
});

describe('ExcluirLanding e RetirarLanding (RF23, RF24)', () => {
  it('RF23: publicada no ar responde LANDING_NAO_PODE_EXCLUIR; vencida exclui e audita', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const excluir = () =>
      kit.excluir.executar({
        organizacaoId: ORGANIZACAO_ID,
        landingId: landing.dados.id,
        usuarioId: USUARIO_ID,
        ip: '10.0.0.1',
        rastreio: 'req-2',
      });
    expect(await codigoDe(excluir)).toBe('LANDING_NAO_PODE_EXCLUIR');
    kit.relogio.avancarSegundos(24 * 3600);
    await excluir();
    expect(kit.landings.props(landing.dados.id).status).toBe('APAGADA');
    expect(kit.auditoria.entradas.at(-1)).toMatchObject({
      acao: 'landing.excluida',
      recursoId: landing.dados.id,
      ip: '10.0.0.1',
      rastreio: 'req-2',
      dados: { statusAnterior: 'VENCIDA' },
    });
    await excluir();
    expect(kit.auditoria.entradas.filter((e) => e.acao === 'landing.excluida')).toHaveLength(1);
  });

  it('RF24: retira com motivo e auditoria; repetir nao audita de novo', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const retirar = () =>
      kit.retirar.executar({
        landingId: landing.dados.id,
        motivo: ' Phishing ',
        usuarioId: ADMIN_PLATAFORMA_ID,
        ip: '10.0.0.5',
        rastreio: 'req-5',
      });
    const retirada = await retirar();
    expect(retirada.status).toBe('RETIRADA');
    expect(kit.auditoria.entradas.at(-1)).toMatchObject({
      acao: 'landing.retirada',
      atorId: ADMIN_PLATAFORMA_ID,
      organizacaoId: ORGANIZACAO_ID,
      ip: '10.0.0.5',
      rastreio: 'req-5',
      dados: { statusAnterior: 'PUBLICADA', motivo: 'Phishing' },
    });
    await retirar();
    expect(kit.auditoria.entradas.filter((e) => e.acao === 'landing.retirada')).toHaveLength(1);
    expect(
      await codigoDe(() =>
        kit.retirar.executar({ landingId: 'nao-existe', motivo: 'Golpe', usuarioId: 'x' }),
      ),
    ).toBe('LANDING_NAO_ENCONTRADA');
  });
});

describe('ResolverLandingPublica (RF21, RF25, RF28, RF29)', () => {
  it('serve publicada no ar; para no vencimento mesmo antes do job', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const slug = landing.dados.slug ?? '';
    const publica = await kit.resolver.executar({ slug });
    expect(publica).toMatchObject({ landingId: landing.dados.id, slug, previa: false });
    expect(publica?.dados.empresa.nomeEmpresa).toBe('Atlas Comunicação Digital');
    kit.relogio.avancarSegundos(24 * 3600);
    expect(await kit.resolver.executar({ slug })).toBeNull();
    expect(await kit.resolver.executar({ slug: 'nao-existe' })).toBeNull();
  });

  it('RF28: organizacao bloqueada e retirada nao sao servidas', async () => {
    const kit = montarLandings();
    const { landing } = await publicarLanding(kit, 24);
    const slug = landing.dados.slug ?? '';
    kit.situacao.bloqueadas.add(ORGANIZACAO_ID);
    expect(await kit.resolver.executar({ slug })).toBeNull();
    kit.situacao.bloqueadas.clear();
    const previa = await kit.previa.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: landing.dados.id,
    });
    const token = new URL(previa.url).searchParams.get('previa') ?? '';
    await kit.retirar.executar({ landingId: landing.dados.id, motivo: 'Golpe', usuarioId: 'x' });
    expect(await kit.resolver.executar({ slug })).toBeNull();
    expect(await kit.resolver.executar({ slug, tokenPrevia: token })).toBeNull();
  });

  it('RF29: previa de rascunho com token do slug; token de outro slug ou expirado nao vale', async () => {
    const kit = montarLandings();
    const criada = await criarLanding(kit, { slug: 'atlas' });
    await criarLanding(kit, { slug: 'outra' });
    const imagem = await kit.enviarImagem.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
      uso: 'LOGO',
      conteudo: Buffer.from('png'),
    });
    const previa = await kit.previa.executar({
      organizacaoId: ORGANIZACAO_ID,
      landingId: criada.dados.id,
    });
    const token = new URL(previa.url).searchParams.get('previa') ?? '';
    const resolvida = await kit.resolver.executar({ slug: 'atlas', tokenPrevia: token });
    expect(resolvida?.previa).toBe(true);
    expect([...(resolvida?.imagemIds ?? [])]).toEqual([imagem.id]);
    expect(await kit.resolver.executar({ slug: 'atlas' })).toBeNull();
    expect(await kit.resolver.executar({ slug: 'outra', tokenPrevia: token })).toBeNull();
    kit.tokens.expirar(token);
    expect(await kit.resolver.executar({ slug: 'atlas', tokenPrevia: token })).toBeNull();
  });
});
