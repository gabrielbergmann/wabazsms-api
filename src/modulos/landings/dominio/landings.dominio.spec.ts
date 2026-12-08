import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { CORES_SUGERIDAS, DESCRICAO_ESTILOS, DESCRICAO_MODELOS } from './catalogo-visual';
import { corCanonica, ehCorHex } from './cor-hex.valor';
import {
  aplicarSecoes,
  dadosApagados,
  dadosIniciais,
  imagensCitadas,
  pendenciasParaPublicar,
} from './dados-landing';
import { chaveObjetoImagem } from './imagem-landing';
import { LandingErros } from './landing.erros';
import { ehPrazoLanding, prazoEmMs, prazoLanding } from './prazo-landing.valor';
import { precoLandingValidado } from './preco-landing';
import { novaPublicacao } from './publicacao-landing';
import { SlugLanding } from './slug-landing.valor';
import { textosLegaisPadrao } from './textos-legais';
import { dadosCompletos } from '../../../../test/falsos/landings';

function codigoDe(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

describe('SlugLanding', () => {
  it('RF04: recusa fora do padrao, xn-- e reservados', () => {
    expect(SlugLanding.motivoRecusa('atlas-comunicacao')).toBeNull();
    expect(SlugLanding.motivoRecusa('ab')).toBe('INVALIDO');
    expect(SlugLanding.motivoRecusa('-abc')).toBe('INVALIDO');
    expect(SlugLanding.motivoRecusa('abc-')).toBe('INVALIDO');
    expect(SlugLanding.motivoRecusa('Abc')).toBe('INVALIDO');
    expect(SlugLanding.motivoRecusa('a'.repeat(41))).toBe('INVALIDO');
    expect(SlugLanding.motivoRecusa('xn--abc')).toBe('INVALIDO');
    expect(SlugLanding.motivoRecusa('admin')).toBe('RESERVADO');
    expect(codigoDe(() => SlugLanding.criar('ab'))).toBe('LANDING_SLUG_INVALIDO');
    expect(codigoDe(() => SlugLanding.criar('xn--abc'))).toBe('LANDING_SLUG_INVALIDO');
    expect(codigoDe(() => SlugLanding.criar('-abc'))).toBe('LANDING_SLUG_INVALIDO');
    expect(codigoDe(() => SlugLanding.criar('admin'))).toBe('LANDING_SLUG_INDISPONIVEL');
    expect(SlugLanding.criar('atlas').valor).toBe('atlas');
    expect(SlugLanding.reconstituir('atlas').valor).toBe('atlas');
  });

  it('RF01: base sem acento, com hifens e tamanho minimo', () => {
    expect(SlugLanding.baseDoNome('Atlas Comunicação Digital')).toBe('atlas-comunicacao-digital');
    expect(SlugLanding.baseDoNome('  --Ótica & Cia--  ')).toBe('otica-cia');
    expect(SlugLanding.baseDoNome('AB')).toBe('empresa-ab');
    expect(SlugLanding.baseDoNome('!!!')).toBe('empresa');
    expect(SlugLanding.baseDoNome(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39));
  });

  it('RF01: candidatos com sufixo numerico que cabem em 40 caracteres', () => {
    expect(SlugLanding.candidato('atlas', 1).valor).toBe('atlas');
    expect(SlugLanding.candidato('atlas', 2).valor).toBe('atlas-2');
    expect(SlugLanding.candidato('admin', 1).valor).toBe('admin-2');
    const longo = `${'a'.repeat(37)}-bc`;
    expect(SlugLanding.candidato(longo, 12).valor).toBe(`${'a'.repeat(37)}-12`);
  });
});

describe('prazo, cor, catalogo e textos legais', () => {
  it('aceita so 24, 48 e 72 horas', () => {
    expect(ehPrazoLanding(48)).toBe(true);
    expect(ehPrazoLanding(12)).toBe(false);
    expect(prazoLanding(72)).toBe(72);
    expect(codigoDe(() => prazoLanding(96))).toBe('LANDING_PRAZO_INVALIDO');
    expect(prazoEmMs(24)).toBe(86_400_000);
  });

  it('cor so #RRGGBB, gravada em minusculas', () => {
    expect(ehCorHex('#0F7A52')).toBe(true);
    expect(ehCorHex('red')).toBe(false);
    expect(ehCorHex('#0f7a52;}')).toBe(false);
    expect(corCanonica('#0F7A52')).toBe('#0f7a52');
  });

  it('RF06: tres modelos, tres estilos e a paleta do prototipo', () => {
    expect(DESCRICAO_MODELOS.map((modelo) => modelo.id)).toEqual([
      'CORPORATIVO',
      'MODERNO',
      'MINIMALISTA',
    ]);
    expect(DESCRICAO_ESTILOS.map((estilo) => estilo.id)).toEqual(['CLARO', 'SUAVE', 'ESCURO']);
    expect(CORES_SUGERIDAS.every(ehCorHex)).toBe(true);
  });

  it('RF07: textos padrao com o nome da empresa (ou um nome generico)', () => {
    const textos = textosLegaisPadrao(' Atlas ');
    expect(textos.politicaPrivacidade).toContain('A Atlas respeita');
    expect(textos.termosUso).toContain('serviços da Atlas');
    expect(textosLegaisPadrao('  ').politicaPrivacidade).toContain('nossa empresa');
  });
});

describe('dados da landing', () => {
  it('RF03: substitui so as secoes enviadas', () => {
    const atual = dadosIniciais();
    const contato = { email: 'a@b.com' };
    const novo = aplicarSecoes(atual, { contato });
    expect(novo.contato).toBe(contato);
    expect(novo.empresa).toBe(atual.empresa);
    const todas = aplicarSecoes(atual, dadosCompletos());
    expect(todas).toEqual(dadosCompletos());
  });

  it('RF15: lista os obrigatorios que faltam, aceitando telefone no lugar do WhatsApp', () => {
    expect(pendenciasParaPublicar(dadosCompletos())).toEqual([]);
    const vazio = pendenciasParaPublicar(dadosIniciais()).map((pendencia) => pendencia.campo);
    expect(vazio).toEqual([
      'empresa.nomeEmpresa',
      'empresa.descricao',
      'contato.email',
      'contato.whatsapp',
      'contato.endereco',
      'contato.cidade',
      'contato.uf',
      'institucional.sobre',
      'institucional.servicos',
      'legal.politicaPrivacidade',
      'legal.termosUso',
    ]);
    const comTelefone = dadosCompletos();
    comTelefone.contato = { ...comTelefone.contato, whatsapp: undefined, telefone: '551130402210' };
    expect(pendenciasParaPublicar(comTelefone)).toEqual([]);
    const emBranco = dadosCompletos();
    emBranco.empresa = { ...emBranco.empresa, descricao: '   ' };
    expect(pendenciasParaPublicar(emBranco).map((pendencia) => pendencia.campo)).toEqual([
      'empresa.descricao',
    ]);
  });

  it('imagens citadas e dados apagados sem conteudo do cliente', () => {
    expect(imagensCitadas(dadosIniciais().identidadeVisual)).toEqual([]);
    expect(
      imagensCitadas({
        ...dadosIniciais().identidadeVisual,
        logoImagemId: 'l',
        galeriaImagemIds: ['g1', 'g2'],
      }),
    ).toEqual(['l', 'g1', 'g2']);
    expect(dadosApagados()).toEqual({
      empresa: {},
      contato: {},
      institucional: { servicos: [] },
      legal: {},
      identidadeVisual: dadosIniciais().identidadeVisual,
    });
  });
});

describe('publicacao, imagem, preco e erros', () => {
  it('publicacao guarda o preco e o aviso so na primeira publicacao', () => {
    const base = {
      id: 'p1',
      organizacaoId: 'o1',
      landingId: 'l1',
      prazo: 24 as const,
      preco: Dinheiro.deCentavos(1500n),
      mudanca: { venceEmAntes: null, venceEmDepois: new Date('2026-12-04T00:00:00Z') },
      usuarioId: 'u1',
      agora: new Date('2026-12-03T00:00:00Z'),
    };
    expect(novaPublicacao({ ...base, tipo: 'PUBLICACAO' })).toMatchObject({
      prazoHoras: 24,
      cienteSemGarantiaEm: base.agora,
      criadoPorUsuarioId: 'u1',
    });
    expect(novaPublicacao({ ...base, tipo: 'RENOVACAO' }).cienteSemGarantiaEm).toBeNull();
  });

  it('chave do objeto gerada pela API', () => {
    expect(chaveObjetoImagem('l1', 'i1')).toBe('landings/l1/i1.webp');
  });

  it('preco entre R$ 1,00 e R$ 1.000,00; null remove', () => {
    expect(precoLandingValidado(null)).toBeNull();
    expect(precoLandingValidado(1500)?.centavos).toBe(1500n);
    expect(codigoDe(() => precoLandingValidado(1.5))).toBe('LANDING_PRECO_INVALIDO');
    expect(codigoDe(() => precoLandingValidado(99))).toBe('LANDING_PRECO_INVALIDO');
    expect(codigoDe(() => precoLandingValidado(100_001))).toBe('LANDING_PRECO_INVALIDO');
  });

  it('erros com o tipo e as extensoes do contrato', () => {
    expect(LandingErros.imagemGrandeDemais(5_242_880).mensagemUsuario).toContain('5 MB');
    expect(LandingErros.imagemGrandeDemais(1_572_864).mensagemUsuario).toContain('1,5 MB');
    expect(LandingErros.imagemDimensoesInvalidas(4000).extensoes).toEqual({ maximoPixels: 4000 });
    expect(LandingErros.slugIndisponivel().mensagemUsuario).toContain('em uso');
    const tipos = [
      LandingErros.naoEncontrada(),
      LandingErros.limiteOrganizacao(20),
      LandingErros.precoIndisponivel(48),
      LandingErros.avisoNaoConfirmado(),
      LandingErros.imagemTipoInvalido(),
      LandingErros.imagemCorrompida(),
      LandingErros.imagemLimite(6),
      LandingErros.armazenamentoIndisponivel(),
      LandingErros.semOrganizacaoAtiva(),
    ].map((erro) => [erro.codigo, erro.tipo]);
    expect(tipos).toEqual([
      ['LANDING_NAO_ENCONTRADA', 'NAO_ENCONTRADO'],
      ['LANDING_LIMITE_ORGANIZACAO', 'REGRA_NEGOCIO'],
      ['LANDING_PRECO_INDISPONIVEL', 'REGRA_NEGOCIO'],
      ['LANDING_AVISO_NAO_CONFIRMADO', 'VALIDACAO'],
      ['LANDING_IMAGEM_TIPO_INVALIDO', 'VALIDACAO'],
      ['LANDING_IMAGEM_CORROMPIDA', 'VALIDACAO'],
      ['LANDING_IMAGEM_LIMITE', 'REGRA_NEGOCIO'],
      ['LANDING_ARMAZENAMENTO_INDISPONIVEL', 'INDISPONIVEL'],
      ['LANDING_SEM_ORGANIZACAO_ATIVA', 'PROIBIDO'],
    ]);
  });
});
