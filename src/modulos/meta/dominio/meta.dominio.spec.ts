import { describe, expect, it } from '@jest/globals';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import type { TipoErro } from '../../../compartilhado/dominio/erro-dominio';
import type { SituacaoContaMeta } from './conta-meta';
import {
  digitosTelefone,
  efeitoAtualizacaoConta,
  motivoRecusaNome,
  motivoWabaIndisponivel,
  numeroSemCodigoPais,
} from './conta-meta';
import { FalhaMeta } from './falha-meta';
import { MetaErros } from './meta.erros';
import { NomeExibicao } from './nome-exibicao';
import type { OperacaoMeta } from './tradutor-erro-meta';
import {
  esperaAntesDaTentativa,
  MENSAGENS_ATIVACAO,
  tentativasMaximas,
  traduzirFalhaMeta,
} from './tradutor-erro-meta';

const OPERACOES: readonly OperacaoMeta[] = [
  'ADICIONAR_NUMERO',
  'PEDIR_CODIGO',
  'CONFIRMAR_CODIGO',
  'REGISTRAR_NUMERO',
  'GESTAO',
];

function falha(codigo: number | null, statusHttp: number | null = 400): FalhaMeta {
  return new FalhaMeta('teste', codigo, null, statusHttp);
}

describe('FalhaMeta', () => {
  it('guarda só o que serve para decidir, sem o texto da Meta', () => {
    const erro = new FalhaMeta('register', 133016, 2388001, 400);
    expect(erro).toBeInstanceOf(Error);
    expect(erro.name).toBe('FalhaMeta');
    expect(erro.message).toBe('FALHA_META:register:133016');
    expect(erro.operacao).toBe('register');
    expect(erro.codigo).toBe(133016);
    expect(erro.subcodigo).toBe(2388001);
    expect(erro.statusHttp).toBe(400);
  });

  it('descreve a falha de rede com código nulo', () => {
    const erro = new FalhaMeta('request_code', null, null, null);
    expect(erro.message).toBe('FALHA_META:request_code:null');
    expect(erro.statusHttp).toBeNull();
  });
});

describe('traduzirFalhaMeta', () => {
  describe('transitórias (RF21)', () => {
    it.each([
      ['rede ou tempo esgotado', null, null],
      ['rede com código', 4, null],
      ['HTTP 429', 100, 429],
      ['HTTP 500', 1, 500],
      ['HTTP 503 sem corpo', null, 503],
      ['HTTP 5xx com código de token', 190, 502],
      ['código 4', 4, 400],
      ['código 80007', 80007, 400],
      ['código 80008', 80008, 400],
    ])('%s', (_caso, codigo, statusHttp) => {
      for (const operacao of OPERACOES) {
        expect(traduzirFalhaMeta(falha(codigo, statusHttp), operacao)).toEqual({
          classe: 'TRANSITORIA',
          codigoErro: 'META_INDISPONIVEL',
          codigoMeta: codigo,
        });
      }
    });

    it('HTTP 499 não é transitório por si só', () => {
      expect(traduzirFalhaMeta(falha(100, 499), 'GESTAO').classe).toBe('PERMANENTE');
    });
  });

  it.each([0, 190])('token inválido (%p) exige reautorização em qualquer operação', (codigo) => {
    for (const operacao of OPERACOES) {
      expect(traduzirFalhaMeta(falha(codigo, 401), operacao)).toEqual({
        classe: 'REAUTORIZACAO',
        motivo: 'TOKEN_INVALIDO',
        codigoMeta: codigo,
      });
    }
  });

  describe('permissão ausente (10, 200 a 299)', () => {
    it.each([10, 200, 250, 299])('%p exige reautorização fora do registro', (codigo) => {
      for (const operacao of OPERACOES.filter((op) => op !== 'REGISTRAR_NUMERO')) {
        expect(traduzirFalhaMeta(falha(codigo, 403), operacao)).toEqual({
          classe: 'REAUTORIZACAO',
          motivo: 'PERMISSAO_REMOVIDA',
          codigoMeta: codigo,
        });
      }
    });

    it.each([10, 200, 299])('%p no registro é permanente (DP-12)', (codigo) => {
      expect(traduzirFalhaMeta(falha(codigo, 403), 'REGISTRAR_NUMERO')).toEqual({
        classe: 'PERMANENTE',
        codigoErro: 'META_PERMISSAO_AUSENTE',
        codigoMeta: codigo,
      });
    });

    it.each([199, 300, 11])('%p fica fora da faixa de permissão', (codigo) => {
      expect(traduzirFalhaMeta(falha(codigo), 'GESTAO')).toEqual({
        classe: 'PERMANENTE',
        codigoErro: 'META_REQUISICAO_RECUSADA',
        codigoMeta: codigo,
      });
    });
  });

  it('2388012 ao adicionar: o número já está na WABA', () => {
    expect(traduzirFalhaMeta(falha(2388012), 'ADICIONAR_NUMERO')).toEqual({
      classe: 'JA_EXISTE',
      codigoMeta: 2388012,
    });
  });

  it('136024 ao pedir o código: o número já foi verificado', () => {
    expect(traduzirFalhaMeta(falha(136024), 'PEDIR_CODIGO')).toEqual({
      classe: 'JA_VERIFICADO',
      codigoMeta: 136024,
    });
  });

  it.each([
    ['ADICIONAR_NUMERO', 100, 'META_NUMERO_RECUSADO'],
    ['ADICIONAR_NUMERO', null, 'META_NUMERO_RECUSADO'],
    ['ADICIONAR_NUMERO', 136024, 'META_NUMERO_RECUSADO'],
    ['ADICIONAR_NUMERO', 2494064, 'META_NUMERO_JA_NO_WHATSAPP'],
    ['PEDIR_CODIGO', 100, 'META_NUMERO_RECUSADO'],
    ['PEDIR_CODIGO', 2388012, 'META_NUMERO_RECUSADO'],
    ['PEDIR_CODIGO', 2494064, 'META_NUMERO_JA_NO_WHATSAPP'],
    ['CONFIRMAR_CODIGO', 136025, 'META_CODIGO_RECUSADO'],
    ['CONFIRMAR_CODIGO', 2494064, 'META_CODIGO_RECUSADO'],
    ['REGISTRAR_NUMERO', 100, 'META_REGISTRO_RECUSADO'],
    ['REGISTRAR_NUMERO', null, 'META_REGISTRO_RECUSADO'],
    ['REGISTRAR_NUMERO', 133016, 'META_LIMITE_REGISTROS'],
    ['GESTAO', 100, 'META_REQUISICAO_RECUSADA'],
    ['GESTAO', 133016, 'META_REQUISICAO_RECUSADA'],
  ] as const)('permanente em %s com código %p: %s', (operacao, codigo, codigoErro) => {
    expect(traduzirFalhaMeta(falha(codigo), operacao)).toEqual({
      classe: 'PERMANENTE',
      codigoErro,
      codigoMeta: codigo,
    });
  });
});

describe('MENSAGENS_ATIVACAO', () => {
  it('tem mensagem simples, sem texto da Meta, para cada código', () => {
    for (const mensagem of Object.values(MENSAGENS_ATIVACAO)) {
      expect(mensagem.length).toBeGreaterThan(20);
      expect(mensagem.endsWith('.')).toBe(true);
    }
  });
});

describe('tentativasMaximas', () => {
  it('no registro limita a 3 (limite de 10 em 72 h da Meta)', () => {
    expect(tentativasMaximas('REGISTRAR_NUMERO', 5)).toBe(3);
    expect(tentativasMaximas('REGISTRAR_NUMERO', 2)).toBe(2);
  });

  it.each(['ADICIONAR_NUMERO', 'PEDIR_CODIGO', 'CONFIRMAR_CODIGO', 'GESTAO'] as const)(
    'em %s usa o valor configurado',
    (operacao) => {
      expect(tentativasMaximas(operacao, 5)).toBe(5);
    },
  );
});

describe('esperaAntesDaTentativa', () => {
  it.each([
    [0, 30_000],
    [1, 30_000],
    [2, 60_000],
    [3, 120_000],
    [5, 480_000],
    [6, 900_000],
    [10, 900_000],
  ])('depois de %p tentativas espera %p ms (teto de 15 min)', (tentativas, espera) => {
    expect(esperaAntesDaTentativa(tentativas)).toBe(espera);
  });
});

describe('motivoWabaIndisponivel', () => {
  it.each([
    ['BANIDA', 'a Meta baniu a conta'],
    ['BANIMENTO_AGENDADO', 'a Meta agendou o banimento da conta'],
    ['RESTRITA', 'a conta está restrita pela Meta'],
    ['NORMAL', null],
  ] as const)('situação %s: %p', (situacaoConta, motivo) => {
    expect(motivoWabaIndisponivel(situacaoConta)).toBe(motivo);
  });
});

describe('efeitoAtualizacaoConta', () => {
  it.each(['PARTNER_APP_UNINSTALLED', 'PARTNER_REMOVED', 'ACCOUNT_DELETED', 'ACCOUNT_OFFBOARDED'])(
    '%s exige reautorização',
    (evento) => {
      expect(efeitoAtualizacaoConta(evento, null)).toEqual({ tipo: 'REAUTORIZAR', motivo: evento });
    },
  );

  it.each([
    ['ACCOUNT_RESTRICTION', null, 'RESTRITA'],
    ['ACCOUNT_RECONNECTED', null, 'NORMAL'],
    ['DISABLED_UPDATE', 'DISABLE', 'BANIDA'],
    ['DISABLED_UPDATE', 'SCHEDULE_FOR_DISABLE', 'BANIMENTO_AGENDADO'],
    ['DISABLED_UPDATE', 'REINSTATE', 'NORMAL'],
  ] as const)(
    '%s com banimento %p muda a situação para %s',
    (evento, estado, situacao: SituacaoContaMeta) => {
      expect(efeitoAtualizacaoConta(evento, estado)).toEqual({ tipo: 'SITUACAO', situacao });
    },
  );

  it.each([
    ['DISABLED_UPDATE', null],
    ['DISABLED_UPDATE', 'DESCONHECIDO'],
    ['DISABLED_UPDATE', 'toString'],
    ['VERIFIED_ACCOUNT', null],
    ['ACCOUNT_VIOLATION', 'DISABLE'],
  ])('%s com banimento %p não tem efeito', (evento, estado) => {
    expect(efeitoAtualizacaoConta(evento, estado)).toEqual({ tipo: 'NENHUM' });
  });
});

describe('telefone', () => {
  it('digitosTelefone mantém só os dígitos', () => {
    expect(digitosTelefone('+55 11 98842-7301')).toBe('5511988427301');
  });

  it.each([
    ['+5511988427301', '11988427301'],
    ['+55 (11) 98842-7301', '11988427301'],
    ['+1 415 555 0100', '14155550100'],
  ])('numeroSemCodigoPais(%p) = %p', (numero, esperado) => {
    expect(numeroSemCodigoPais(numero)).toBe(esperado);
  });
});

describe('motivoRecusaNome', () => {
  it.each([
    [null, null],
    ['NONE', null],
    ['NAME_EMPLOYEE_ISSUE', 'o nome parece ser de um funcionário, não da empresa'],
    ['NAME_INDIVIDUAL_ISSUE', 'o nome parece ser de uma pessoa, não da empresa'],
    ['NAME_ENDCLIENT_NOTRELATED', 'o nome não tem relação clara com a empresa'],
    ['NAME_FORMAT_UNACCEPTABLE', 'o formato do nome não é aceito pela Meta'],
    ['NAME_NOT_CONSISTENT', 'o nome é diferente da marca da empresa'],
    ['OUTRO_MOTIVO', 'a Meta não informou o motivo'],
  ])('%p: %p', (codigo, motivo) => {
    expect(motivoRecusaNome(codigo)).toBe(motivo);
  });
});

describe('NomeExibicao', () => {
  it('aceita de 3 a 80 caracteres, sem espaços nas pontas', () => {
    expect(NomeExibicao.criar('  Loja  ').valor).toBe('Loja');
    expect(NomeExibicao.criar('abc').valor).toBe('abc');
    expect(NomeExibicao.criar('a'.repeat(80)).valor).toBe('a'.repeat(80));
  });

  it.each(['Loja\nDois', 'Loja\rDois'])('recusa quebra de linha em %p', (texto) => {
    expect(() => NomeExibicao.criar(texto)).toThrow(
      expect.objectContaining({
        codigo: 'META_NOME_EXIBICAO_INVALIDO',
        tipo: 'VALIDACAO',
        mensagemUsuario: 'Nome de exibição inválido: não use quebra de linha.',
      }),
    );
  });

  it.each(['ab', '  ab  ', '', 'a'.repeat(81)])('recusa o tamanho de %p', (texto) => {
    expect(() => NomeExibicao.criar(texto)).toThrow(
      expect.objectContaining({
        codigo: 'META_NOME_EXIBICAO_INVALIDO',
        mensagemUsuario: 'Nome de exibição inválido: use de 3 a 80 caracteres.',
      }),
    );
  });
});

describe('MetaErros', () => {
  it.each<[string, ErroDominio, string, TipoErro, Record<string, unknown>]>([
    [
      'semOrganizacaoAtiva',
      MetaErros.semOrganizacaoAtiva(),
      'META_SEM_ORGANIZACAO_ATIVA',
      'PROIBIDO',
      {},
    ],
    [
      'integracaoDesativada',
      MetaErros.integracaoDesativada(),
      'META_INTEGRACAO_DESATIVADA',
      'INDISPONIVEL',
      {},
    ],
    [
      'webhookDesativado',
      MetaErros.webhookDesativado(),
      'META_INTEGRACAO_DESATIVADA',
      'NAO_ENCONTRADO',
      {},
    ],
    ['codigoInvalido', MetaErros.codigoInvalido(), 'META_CODIGO_INVALIDO', 'REGRA_NEGOCIO', {}],
    ['conexaoExpirada', MetaErros.conexaoExpirada(), 'META_CONEXAO_EXPIRADA', 'REGRA_NEGOCIO', {}],
    [
      'permissaoNaoConcedida',
      MetaErros.permissaoNaoConcedida(),
      'META_PERMISSAO_NAO_CONCEDIDA',
      'REGRA_NEGOCIO',
      {},
    ],
    ['nenhumaBm', MetaErros.nenhumaBm(), 'META_NENHUMA_BM', 'REGRA_NEGOCIO', {}],
    ['bmsDemais', MetaErros.bmsDemais(100), 'META_BMS_DEMAIS', 'REGRA_NEGOCIO', { limite: 100 }],
    [
      'bmNaoEncontrada',
      MetaErros.bmNaoEncontrada('bm-1'),
      'META_BM_NAO_ENCONTRADA',
      'NAO_ENCONTRADO',
      { bmId: 'bm-1' },
    ],
    [
      'wabaNaoEncontrada',
      MetaErros.wabaNaoEncontrada('waba-1'),
      'META_WABA_NAO_ENCONTRADA',
      'NAO_ENCONTRADO',
      { wabaId: 'waba-1' },
    ],
    [
      'ativacaoNaoEncontrada',
      MetaErros.ativacaoNaoEncontrada('ativacao-1'),
      'META_ATIVACAO_NAO_ENCONTRADA',
      'NAO_ENCONTRADO',
      { ativacaoId: 'ativacao-1' },
    ],
    [
      'bmExigeReautorizacao',
      MetaErros.bmExigeReautorizacao('bm-1'),
      'META_BM_EXIGE_REAUTORIZACAO',
      'REGRA_NEGOCIO',
      { bmId: 'bm-1' },
    ],
    [
      'wabaIndisponivel',
      MetaErros.wabaIndisponivel('waba-1', 'a Meta baniu a conta'),
      'META_WABA_INDISPONIVEL',
      'REGRA_NEGOCIO',
      { wabaId: 'waba-1' },
    ],
    [
      'bmLimiteNumeros',
      MetaErros.bmLimiteNumeros('bm-1', 2),
      'META_BM_LIMITE_NUMEROS',
      'REGRA_NEGOCIO',
      { bmId: 'bm-1', limite: 2 },
    ],
    [
      'nomeExibicaoInvalido',
      MetaErros.nomeExibicaoInvalido('motivo'),
      'META_NOME_EXIBICAO_INVALIDO',
      'VALIDACAO',
      {},
    ],
    [
      'bmComAtivacaoEmAndamento',
      MetaErros.bmComAtivacaoEmAndamento('bm-1'),
      'META_BM_COM_ATIVACAO_EM_ANDAMENTO',
      'CONFLITO',
      { bmId: 'bm-1' },
    ],
    [
      'pinIndisponivel',
      MetaErros.pinIndisponivel('ativacao-1'),
      'META_PIN_INDISPONIVEL',
      'NAO_ENCONTRADO',
      { ativacaoId: 'ativacao-1' },
    ],
    [
      'indisponivel',
      MetaErros.indisponivel('sincronizar'),
      'META_INDISPONIVEL',
      'INDISPONIVEL',
      { operacao: 'sincronizar' },
    ],
    [
      'assinaturaWebhookInvalida',
      MetaErros.assinaturaWebhookInvalida(),
      'META_WEBHOOK_ASSINATURA_INVALIDA',
      'NAO_AUTENTICADO',
      {},
    ],
    [
      'verificacaoWebhookInvalida',
      MetaErros.verificacaoWebhookInvalida(),
      'META_WEBHOOK_VERIFICACAO_INVALIDA',
      'PROIBIDO',
      {},
    ],
  ])('%s: código, tipo e contexto', (_fabrica, erro, codigo, tipo, contexto) => {
    expect(erro).toBeInstanceOf(ErroDominio);
    expect(erro.codigo).toBe(codigo);
    expect(erro.message).toBe(codigo);
    expect(erro.tipo).toBe(tipo);
    expect(erro.contexto).toEqual(contexto);
    expect(erro.mensagemUsuario.length).toBeGreaterThan(0);
  });

  it('cobre todas as fábricas do catálogo', () => {
    expect(Object.keys(MetaErros)).toHaveLength(20);
  });

  it('põe o motivo e o limite na mensagem ao usuário', () => {
    expect(MetaErros.wabaIndisponivel('waba-1', 'a Meta baniu a conta').mensagemUsuario).toBe(
      'Esta conta do WhatsApp não aceita novos números agora: a Meta baniu a conta. Escolha outra conta.',
    );
    expect(MetaErros.bmLimiteNumeros('bm-1', 2).mensagemUsuario).toBe(
      'Esta BM já chegou ao limite de 2 números da Meta. Verifique a empresa na Meta ou escolha outra BM.',
    );
    expect(MetaErros.nomeExibicaoInvalido('use de 3 a 80 caracteres').mensagemUsuario).toBe(
      'Nome de exibição inválido: use de 3 a 80 caracteres.',
    );
  });
});
