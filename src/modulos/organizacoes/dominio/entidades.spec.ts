import { describe, expect, it } from '@jest/globals';
import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { Convite } from './convite.entidade';
import { Membro } from './membro.entidade';
import { Organizacao } from './organizacao.entidade';
import { Telefone } from './telefone.valor';

const AGORA = new Date('2026-12-03T12:00:00.000Z');
const depois = (segundos: number): Date => new Date(AGORA.getTime() + segundos * 1000);
const SETE_DIAS = 604800;

const codigo = (acao: () => unknown): string | null => {
  try {
    acao();
    return null;
  } catch (erro) {
    return erro instanceof Error && 'codigo' in erro ? String(erro.codigo) : 'outro';
  }
};

function convite(): Convite {
  return Convite.criar({
    id: 'c1',
    organizacaoId: 'o1',
    email: ' Novo@Exemplo.com.br ',
    perfil: 'OPERADOR',
    tokenHash: 'h1',
    convidadoPorUsuarioId: 'u1',
    validadeSegundos: SETE_DIAS,
    agora: AGORA,
  });
}

describe('Convite', () => {
  it('nasce pendente, com e-mail normalizado e validade de 7 dias', () => {
    const novo = convite();
    expect(novo.email).toBe('novo@exemplo.com.br');
    expect(novo.envios).toBe(1);
    expect(novo.perfil).toBe('OPERADOR');
    expect(novo.organizacaoId).toBe('o1');
    expect(novo.paraProps().expiraEm).toEqual(depois(SETE_DIAS));
    expect(novo.situacao(AGORA)).toBe('PENDENTE');
    expect(novo.situacao(depois(SETE_DIAS))).toBe('EXPIRADO');
    expect(novo.estaVigente(depois(SETE_DIAS - 1))).toBe(true);
  });

  it('reenvia com token novo e validade renovada, respeitando o intervalo', () => {
    const novo = convite();
    const opcoes = { validadeSegundos: SETE_DIAS, intervaloMinimoSegundos: 60 };
    expect(
      codigo(() => {
        novo.reenviar('h2', depois(10), opcoes);
      }),
    ).toBe('ORGANIZACAO_CONVITE_REENVIO_MUITO_CEDO');
    novo.reenviar('h2', depois(60), opcoes);
    expect(novo.paraProps()).toMatchObject({
      tokenHash: 'h2',
      envios: 2,
      expiraEm: depois(60 + SETE_DIAS),
      ultimoEnvioEm: depois(60),
    });
  });

  it('cancela e aceita só quando pendente (e vigente, no aceite)', () => {
    const cancelado = convite();
    cancelado.cancelar(depois(1));
    expect(cancelado.situacao(depois(2))).toBe('CANCELADO');
    expect(
      codigo(() => {
        cancelado.cancelar(depois(3));
      }),
    ).toBe('ORGANIZACAO_CONVITE_NAO_PENDENTE');
    expect(
      codigo(() => {
        cancelado.reenviar('h', depois(999), { validadeSegundos: 1, intervaloMinimoSegundos: 0 });
      }),
    ).toBe('ORGANIZACAO_CONVITE_NAO_PENDENTE');
    expect(
      codigo(() => {
        cancelado.aceitar('u2', depois(4));
      }),
    ).toBe('ORGANIZACAO_CONVITE_INVALIDO');

    const vencido = convite();
    expect(
      codigo(() => {
        vencido.aceitar('u2', depois(SETE_DIAS));
      }),
    ).toBe('ORGANIZACAO_CONVITE_INVALIDO');

    const aceito = convite();
    aceito.aceitar('u2', depois(5));
    expect(aceito.situacao(depois(SETE_DIAS * 2))).toBe('ACEITO');
    expect(aceito.paraProps()).toMatchObject({ aceitoPorUsuarioId: 'u2', aceitoEm: depois(5) });
    expect(Convite.reconstituir(aceito.paraProps()).id).toBe('c1');
  });
});

describe('Membro', () => {
  const membro = (): Membro =>
    Membro.criar({ id: 'm1', organizacaoId: 'o1', usuarioId: 'u1', perfil: 'ADMIN', agora: AGORA });

  it('altera perfil devolvendo o anterior, desativa, reativa e registra acesso', () => {
    const alvo = membro();
    expect(alvo.alterarPerfil('FINANCEIRO', depois(1))).toBe('ADMIN');
    expect(
      codigo(() => {
        alvo.reativar(depois(2));
      }),
    ).toBe('ORGANIZACAO_MEMBRO_JA_ATIVO');
    alvo.desativar(depois(3));
    expect(alvo.ehAtivo()).toBe(false);
    expect(
      codigo(() => {
        alvo.desativar(depois(4));
      }),
    ).toBe('ORGANIZACAO_MEMBRO_JA_DESATIVADO');
    alvo.reativar(depois(5));
    expect(alvo.status).toBe('ATIVO');
    alvo.registrarAcesso(depois(6));
    expect(alvo.paraProps()).toMatchObject({
      perfil: 'FINANCEIRO',
      ultimoAcessoEm: depois(6),
      organizacaoId: 'o1',
    });
  });
});

describe('Organizacao.editar e Telefone', () => {
  const organizacao = (): Organizacao =>
    Organizacao.criar({
      id: 'o1',
      nome: 'Loja',
      documentoTipo: 'CNPJ',
      documentoNumero: '11444777000161',
      emailContato: 'contato@exemplo.com.br',
      criadaPorUsuarioId: 'u1',
      agora: AGORA,
    });

  it('bloqueia e desbloqueia pela plataforma; repetir não muda nada (spec 010)', () => {
    const alvo = organizacao();
    expect(alvo.desbloquear(depois(1))).toBe(false);
    expect(alvo.bloquear('Fraude confirmada no cadastro', depois(1))).toBe(true);
    expect(alvo.bloquear('Outro motivo qualquer', depois(2))).toBe(false);
    expect(alvo.status).toBe('BLOQUEADA');
    expect(alvo.bloqueadaEm).toEqual(depois(1));
    expect(alvo.bloqueioMotivo).toBe('Fraude confirmada no cadastro');
    expect(alvo.desbloquear(depois(3))).toBe(true);
    expect(alvo.paraProps()).toMatchObject({
      status: 'ATIVA',
      bloqueadaEm: null,
      bloqueioMotivo: null,
      atualizadoEm: depois(3),
    });
  });

  it('grava só os campos enviados e devolve os que mudaram', () => {
    const alvo = organizacao();
    expect(alvo.editar({ telefone: '+5511988887777' }, depois(1))).toEqual(['telefone']);
    expect(alvo.paraProps()).toMatchObject({
      telefone: '+5511988887777',
      nome: 'Loja',
      atualizadoEm: depois(1),
    });
    expect(
      alvo.editar(
        {
          nome: ' Loja Nova ',
          documento: '529.982.247-25',
          emailContato: 'NOVO@exemplo.com.br',
          telefone: null,
        },
        depois(2),
      ),
    ).toEqual(['nome', 'documento', 'emailContato', 'telefone']);
    expect(alvo.paraProps()).toMatchObject({
      nome: 'Loja Nova',
      documentoTipo: 'CPF',
      documentoNumero: '52998224725',
      emailContato: 'novo@exemplo.com.br',
      telefone: null,
    });
  });

  it('não muda nada quando os valores são iguais', () => {
    const alvo = organizacao();
    expect(
      alvo.editar(
        { nome: 'Loja', documento: '11444777000161', emailContato: 'contato@exemplo.com.br' },
        depois(1),
      ),
    ).toEqual([]);
    expect(alvo.paraProps().atualizadoEm).toEqual(AGORA);
  });

  it('recusa documento e telefone inválidos', () => {
    expect(() => organizacao().editar({ documento: '11444777000160' }, AGORA)).toThrow(
      ErroValidacao,
    );
    expect(() => Telefone.criar('11988887777')).toThrow(ErroValidacao);
    expect(() => Telefone.criar('+55119888')).toThrow(ErroValidacao);
    expect(Telefone.criar(' +551133334444 ').valor).toBe('+551133334444');
  });
});
