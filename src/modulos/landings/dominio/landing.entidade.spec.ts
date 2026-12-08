import { describe, expect, it } from '@jest/globals';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { dadosIniciais } from './dados-landing';
import { Landing, type PropsLanding } from './landing.entidade';
import { dadosCompletos } from '../../../../test/falsos/landings';
import { SlugLanding } from './slug-landing.valor';

const HORA = 3_600_000;
const DIA = 24 * HORA;
const T0 = new Date('2026-12-07T12:00:00Z');
const em = (ms: number): Date => new Date(T0.getTime() + ms);

function codigoDe(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

function rascunho(completo = true): Landing {
  return Landing.criar({
    id: 'l1',
    organizacaoId: 'o1',
    nome: 'Atlas',
    slug: SlugLanding.criar('atlas'),
    dados: completo ? dadosCompletos() : dadosIniciais(),
    criadoPorUsuarioId: 'u1',
    agora: T0,
  });
}

function comStatus(mudanca: Partial<PropsLanding>): Landing {
  return Landing.reconstituir({ ...rascunho().paraProps(), ...mudanca });
}

function publicada(prazo: 24 | 48 | 72 = 24): Landing {
  const landing = rascunho();
  landing.publicar(prazo, T0);
  return landing;
}

describe('Landing', () => {
  it('RF01: nasce em RASCUNHO, com slug, sem vencimento e editavel', () => {
    const landing = rascunho();
    expect(landing.id).toBe('l1');
    expect(landing.organizacaoId).toBe('o1');
    expect(landing.status).toBe('RASCUNHO');
    expect(landing.slug).toBe('atlas');
    expect(landing.venceEm).toBeNull();
    expect(landing.dados.empresa.nomeEmpresa).toBe('Atlas Comunicação Digital');
    expect(landing.paraProps()).toMatchObject({ versaoDados: 1, criadoEm: T0 });
    expect(landing.slugEditavel()).toBe(true);
    expect(landing.estaNoAr(T0)).toBe(false);
    expect(landing.statusEfetivo(T0)).toBe('RASCUNHO');
    expect(landing.renovavelAte(T0, 7)).toBeNull();
  });

  it('RF03, RF05: edita nome, slug e secoes; slug fixo apos a primeira publicacao', () => {
    const landing = rascunho(false);
    landing.renomear('Nova', em(1));
    landing.trocarSlug(SlugLanding.criar('atlas'), em(1));
    landing.trocarSlug(SlugLanding.criar('atlas-2'), em(2));
    expect(landing.slug).toBe('atlas-2');
    expect(landing.paraProps()).toMatchObject({ nome: 'Nova', atualizadoEm: em(2) });
    landing.atualizarDados({ empresa: { nomeEmpresa: 'X' } }, [], em(3));
    expect(landing.dados.empresa).toEqual({ nomeEmpresa: 'X' });
    expect(landing.pendencias().length).toBeGreaterThan(0);

    const noAr = publicada();
    expect(noAr.slugEditavel()).toBe(false);
    expect(
      codigoDe(() => {
        noAr.trocarSlug(SlugLanding.criar('outro'), T0);
      }),
    ).toBe('LANDING_SLUG_NAO_EDITAVEL');
    noAr.trocarSlug(SlugLanding.criar('atlas'), T0);
    noAr.atualizarDados({ legal: { politicaPrivacidade: 'P', termosUso: 'T' } }, [], em(1));
    expect(noAr.dados.legal.termosUso).toBe('T');
  });

  it('RF10, RF11: imagens citadas precisam ser da landing; logo substitui e galeria acumula', () => {
    const landing = rascunho();
    const identidade = { ...landing.dados.identidadeVisual, logoImagemId: 'x' };
    expect(
      codigoDe(() => {
        landing.atualizarDados({ identidadeVisual: identidade }, ['y'], T0);
      }),
    ).toBe('LANDING_IMAGEM_NAO_ENCONTRADA');
    landing.atualizarDados({ identidadeVisual: identidade }, ['x'], T0);

    expect(landing.definirLogo('logo2', em(1))).toBe('x');
    expect(landing.definirLogo('logo3', em(1))).toBe('logo2');
    landing.adicionarImagemGaleria('g1', em(2));
    landing.adicionarImagemGaleria('g2', em(2));
    landing.esquecerImagem('g1', em(3));
    expect(landing.dados.identidadeVisual).toMatchObject({
      logoImagemId: 'logo3',
      galeriaImagemIds: ['g2'],
    });
    landing.esquecerImagem('logo3', em(3));
    expect(landing.dados.identidadeVisual.logoImagemId).toBeNull();
  });

  it('RF08: RETIRADA e APAGADA recusam qualquer edicao', () => {
    for (const status of ['RETIRADA', 'APAGADA'] as const) {
      const landing = comStatus({ status });
      expect(landing.slugEditavel()).toBe(false);
      const acoes = [
        () => {
          landing.exigirEditavel();
        },
        () => {
          landing.renomear('x', T0);
        },
        () => {
          landing.trocarSlug(SlugLanding.criar('outra'), T0);
        },
        () => {
          landing.atualizarDados({}, [], T0);
        },
        () => landing.definirLogo('i', T0),
        () => {
          landing.adicionarImagemGaleria('i', T0);
        },
        () => {
          landing.esquecerImagem('i', T0);
        },
        () => landing.publicar(24, T0),
      ];
      for (const acao of acoes) expect(codigoDe(acao)).toBe('LANDING_EDICAO_NAO_PERMITIDA');
    }
  });

  it('RF13, RF15: publica so RASCUNHO completo, com venceEm = agora + prazo', () => {
    const incompleta = rascunho(false);
    expect(codigoDe(() => incompleta.publicar(24, T0))).toBe('LANDING_INCOMPLETA');

    const landing = rascunho();
    expect(landing.publicar(48, T0)).toEqual({ venceEmAntes: null, venceEmDepois: em(48 * HORA) });
    expect(landing.status).toBe('PUBLICADA');
    expect(landing.paraProps().publicadaPrimeiraVezEm).toEqual(T0);
    expect(landing.estaNoAr(em(48 * HORA - 1))).toBe(true);
    expect(codigoDe(() => landing.publicar(24, T0))).toBe('LANDING_JA_PUBLICADA');
  });

  it('RF21: fora do ar exatamente no vencimento, mesmo antes da tarefa gravar VENCIDA', () => {
    const landing = publicada(24);
    expect(landing.estaNoAr(em(DIA))).toBe(false);
    expect(landing.statusEfetivo(em(DIA))).toBe('VENCIDA');
    expect(landing.statusEfetivo(em(DIA - 1))).toBe('PUBLICADA');
    expect(landing.renovavelAte(em(DIA), 7)).toEqual(em(8 * DIA));
    expect(landing.renovavelAte(em(1), 7)).toBeNull();
  });

  it('RF21: vencer grava VENCIDA com vencidaEm = venceEm; ignora renovada ou ainda no ar', () => {
    expect(rascunho().vencer(em(DIA))).toBe(false);
    const landing = publicada(24);
    expect(landing.vencer(em(DIA - 1))).toBe(false);
    expect(landing.vencer(em(DIA), em(2 * DIA))).toBe(false);
    expect(landing.vencer(em(DIA + 5), em(DIA))).toBe(true);
    expect(landing.status).toBe('VENCIDA');
    expect(landing.paraProps().vencidaEm).toEqual(em(DIA));
    expect(landing.vencer(em(DIA + 5))).toBe(false);
    const semEsperado = publicada(24);
    expect(semEsperado.vencer(em(2 * DIA))).toBe(true);
  });

  it('RF18, RF19: renova somando a max(venceEm, agora) e respeita a janela', () => {
    expect(codigoDe(() => rascunho().renovar(24, T0, 7))).toBe('LANDING_RENOVACAO_NAO_PERMITIDA');
    expect(codigoDe(() => comStatus({ status: 'RETIRADA' }).renovar(24, T0, 7))).toBe(
      'LANDING_RENOVACAO_NAO_PERMITIDA',
    );
    expect(codigoDe(() => comStatus({ status: 'PUBLICADA' }).renovar(24, T0, 7))).toBe(
      'LANDING_RENOVACAO_NAO_PERMITIDA',
    );

    const noAr = publicada(24);
    expect(noAr.renovar(72, em(HORA), 7)).toEqual({
      venceEmAntes: em(DIA),
      venceEmDepois: em(DIA + 72 * HORA),
    });

    const vencida = publicada(24);
    vencida.vencer(em(2 * DIA));
    expect(vencida.renovar(24, em(3 * DIA), 7)).toEqual({
      venceEmAntes: em(DIA),
      venceEmDepois: em(4 * DIA),
    });
    expect(vencida.status).toBe('PUBLICADA');
    expect(vencida.paraProps().vencidaEm).toBeNull();

    const antiga = publicada(24);
    expect(codigoDe(() => antiga.renovar(24, em(8 * DIA + 1), 7))).toBe(
      'LANDING_RENOVACAO_FORA_DO_PRAZO',
    );
    expect(antiga.renovar(24, em(8 * DIA), 7).venceEmDepois).toEqual(em(9 * DIA));
  });

  it('RF20: um aviso por vencimento, a partir da antecedencia e so no ar', () => {
    const antecedencia = 6 * HORA;
    expect(rascunho().registrarAviso(T0, antecedencia)).toBe(false);
    const landing = publicada(24);
    expect(landing.registrarAviso(em(17 * HORA), antecedencia)).toBe(false);
    expect(landing.registrarAviso(em(18 * HORA), antecedencia, em(2 * DIA))).toBe(false);
    expect(landing.registrarAviso(em(18 * HORA), antecedencia, em(DIA))).toBe(true);
    expect(landing.paraProps().avisoVencimentoPara).toEqual(em(DIA));
    expect(landing.registrarAviso(em(19 * HORA), antecedencia)).toBe(false);
    expect(landing.registrarAviso(em(DIA), antecedencia)).toBe(false);
    landing.renovar(24, em(20 * HORA), 7);
    expect(landing.registrarAviso(em(DIA + 18 * HORA), antecedencia)).toBe(true);
  });

  it('RF24: retirada com motivo, idempotente; APAGADA recusa', () => {
    const landing = publicada(24);
    expect(codigoDe(() => landing.retirar(' a ', 'adm', T0))).toBe(
      'LANDING_MOTIVO_RETIRADA_INVALIDO',
    );
    expect(codigoDe(() => landing.retirar('a'.repeat(501), 'adm', T0))).toBe(
      'LANDING_MOTIVO_RETIRADA_INVALIDO',
    );
    expect(landing.retirar('  Golpe  ', 'adm', em(1))).toBe(true);
    expect(landing.paraProps()).toMatchObject({
      status: 'RETIRADA',
      retiradaMotivo: 'Golpe',
      retiradaPorUsuarioId: 'adm',
      retiradaEm: em(1),
    });
    expect(landing.estaNoAr(em(2))).toBe(false);
    expect(landing.retirar('Outro motivo', 'adm', em(3))).toBe(false);
    expect(codigoDe(() => comStatus({ status: 'APAGADA' }).retirar('Golpe', 'adm', T0))).toBe(
      'LANDING_EDICAO_NAO_PERMITIDA',
    );
  });

  it('RF23: exclui so RASCUNHO ou vencida', () => {
    rascunho().exigirExcluivel(T0);
    const landing = publicada(24);
    expect(
      codigoDe(() => {
        landing.exigirExcluivel(em(1));
      }),
    ).toBe('LANDING_NAO_PODE_EXCLUIR');
    landing.exigirExcluivel(em(DIA));
    expect(
      codigoDe(() => {
        comStatus({ status: 'RETIRADA' }).exigirExcluivel(T0);
      }),
    ).toBe('LANDING_NAO_PODE_EXCLUIR');
  });

  it('RF22: retencao conta de vencidaEm ou retiradaEm', () => {
    const limite = em(30 * DIA);
    expect(rascunho().retencaoVencida(limite)).toBe(false);
    expect(comStatus({ status: 'VENCIDA', vencidaEm: em(DIA) }).retencaoVencida(limite)).toBe(true);
    expect(comStatus({ status: 'VENCIDA', vencidaEm: limite }).retencaoVencida(limite)).toBe(false);
    expect(comStatus({ status: 'RETIRADA', retiradaEm: em(DIA) }).retencaoVencida(limite)).toBe(
      true,
    );
    expect(comStatus({ status: 'RETIRADA', retiradaEm: null }).retencaoVencida(limite)).toBe(false);
  });

  it('RF22: apagar libera o slug e descarta o conteudo; repetir nao muda nada', () => {
    const landing = publicada(24);
    landing.vencer(em(DIA));
    landing.apagar(em(2 * DIA));
    expect(landing.paraProps()).toMatchObject({
      status: 'APAGADA',
      slug: null,
      nome: 'Atlas',
      apagadaEm: em(2 * DIA),
      avisoVencimentoPara: null,
    });
    expect(landing.dados.empresa).toEqual({});
    landing.apagar(em(3 * DIA));
    expect(landing.paraProps().apagadaEm).toEqual(em(2 * DIA));
  });
});
