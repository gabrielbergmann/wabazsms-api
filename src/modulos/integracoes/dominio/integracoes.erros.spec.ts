import { describe, expect, it } from '@jest/globals';
import { IntegracoesErros } from './integracoes.erros';

describe('IntegracoesErros', () => {
  it('mantém códigos e tipos do contrato (spec 009, Erros)', () => {
    const erros = [
      IntegracoesErros.chaveAusente(),
      IntegracoesErros.chaveInvalida(),
      IntegracoesErros.ipNaoPermitido('wsms_abc'),
      IntegracoesErros.escopoInsuficiente(['PEDIDOS_LER']),
      IntegracoesErros.semOrganizacaoAtiva(),
      IntegracoesErros.organizacaoBloqueada(),
      IntegracoesErros.muitasFalhasAutenticacao(42),
      IntegracoesErros.limiteChaves(20),
      IntegracoesErros.chaveNaoEncontrada(),
      IntegracoesErros.ipsInvalidos(3),
      IntegracoesErros.urlNaoPermitida('protocolo'),
      IntegracoesErros.limiteWebhooks(10),
      IntegracoesErros.webhookNaoEncontrado(),
      IntegracoesErros.entregaNaoEncontrada(),
      IntegracoesErros.webhookInativo(),
      IntegracoesErros.entregaEmAndamento(),
    ];
    expect(erros.map((erro) => `${erro.codigo}:${erro.tipo}`)).toEqual([
      'API_CHAVE_AUSENTE:NAO_AUTENTICADO',
      'API_CHAVE_INVALIDA:NAO_AUTENTICADO',
      'API_IP_NAO_PERMITIDO:PROIBIDO',
      'API_ESCOPO_INSUFICIENTE:PROIBIDO',
      'ACESSO_SEM_ORGANIZACAO_ATIVA:PROIBIDO',
      'ORGANIZACAO_BLOQUEADA:PROIBIDO',
      'LIMITE_REQUISICOES_EXCEDIDO:LIMITE_EXCEDIDO',
      'API_LIMITE_CHAVES:REGRA_NEGOCIO',
      'API_CHAVE_NAO_ENCONTRADA:NAO_ENCONTRADO',
      'API_IPS_INVALIDOS:VALIDACAO',
      'WEBHOOK_URL_NAO_PERMITIDA:VALIDACAO',
      'WEBHOOK_LIMITE:REGRA_NEGOCIO',
      'WEBHOOK_NAO_ENCONTRADO:NAO_ENCONTRADO',
      'WEBHOOK_ENTREGA_NAO_ENCONTRADA:NAO_ENCONTRADO',
      'WEBHOOK_INATIVO:REGRA_NEGOCIO',
      'WEBHOOK_ENTREGA_EM_ANDAMENTO:CONFLITO',
    ]);
    expect(IntegracoesErros.muitasFalhasAutenticacao(42).mensagemUsuario).toContain('42');
    expect(IntegracoesErros.ipNaoPermitido('wsms_abc').contexto).toEqual({ prefixo: 'wsms_abc' });
  });
});
