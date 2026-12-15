import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { Provedor } from './provedor.entidade';

const T0 = new Date('2026-12-03T12:00:00.000Z');
const depois = (segundos: number): Date => new Date(T0.getTime() + segundos * 1000);
const regras = { falhasParaRetirada: 3, retiradaSegundos: 600 };

const novo = (codigo: 'SVN' | 'SIMULADO' = 'SVN'): Provedor =>
  Provedor.criar({ id: 'p1', codigo, configuracao: { a: 1 }, agora: T0 });

describe('Provedor', () => {
  it('nasce inativo, sem credencial e com os dados do catálogo', () => {
    const provedor = novo();
    expect(provedor.dados).toMatchObject({
      nome: 'SMS Verification Number',
      ativo: false,
      prioridade: 20,
      moeda: 'USD',
      credencialCifrada: null,
    });
    expect(provedor.podeRotear(T0)).toBe(false);
  });

  it('ativa só com credencial e configuração completa', () => {
    const provedor = novo();
    expect(() => {
      provedor.ativar({ producao: false, configuracaoCompleta: true }, T0);
    }).toThrow('PROVEDORES_CREDENCIAL_AUSENTE');
    provedor.configurar({ credencialCifrada: 'x', configuracao: { b: 2 } }, depois(1));
    expect(() => {
      provedor.ativar({ producao: false, configuracaoCompleta: false }, T0);
    }).toThrow('PROVEDORES_CONFIGURACAO_INVALIDA');
    provedor.ativar({ producao: true, configuracaoCompleta: true }, depois(2));
    expect(provedor.podeRotear(depois(2))).toBe(true);
    expect(provedor.dados.atualizadoEm).toEqual(depois(2));
    provedor.desativar(depois(3));
    expect(provedor.dados.ativo).toBe(false);
  });

  it('Simulado ativa sem credencial, mas nunca em produção', () => {
    const simulado = novo('SIMULADO');
    expect(() => {
      simulado.ativar({ producao: true, configuracaoCompleta: true }, T0);
    }).toThrow('PROVEDORES_SIMULADO_EM_PRODUCAO');
    simulado.ativar({ producao: false, configuracaoCompleta: false }, T0);
    expect(simulado.dados.ativo).toBe(true);
  });

  it('prioridade e token do webhook', () => {
    const provedor = novo();
    provedor.definirPrioridade(7, T0);
    provedor.definirTokenWebhookHash('hash', T0);
    expect(provedor.dados.prioridade).toBe(7);
    expect(provedor.dados.tokenWebhookHash).toBe('hash');
    expect(provedor.id).toBe('p1');
    expect(provedor.codigo).toBe('SVN');
  });

  it('retira depois de N falhas seguidas e zera o contador', () => {
    const provedor = novo();
    expect(provedor.registrarFalha('INDISPONIVEL', regras, T0)).toBeNull();
    expect(provedor.registrarFalha('LIMITE', regras, T0)).toBeNull();
    expect(provedor.registrarFalha('SEM_NUMERO', regras, T0)).toEqual({
      ate: depois(600),
      motivo: 'FALHAS',
    });
    expect(provedor.dados.falhasSeguidas).toBe(0);
    expect(provedor.estaRetirado(depois(599))).toBe(true);
    expect(provedor.estaRetirado(depois(600))).toBe(false);
  });

  it('sem saldo e credencial inválida retiram na hora; já retirado só conta', () => {
    const provedor = novo();
    expect(provedor.registrarFalha('SEM_SALDO', regras, T0)?.motivo).toBe('SEM_SALDO');
    expect(provedor.registrarFalha('CREDENCIAL_INVALIDA', regras, depois(1))).toBeNull();
    expect(provedor.dados.falhasSeguidas).toBe(1);
    expect(provedor.dados.motivoRetirada).toBe('SEM_SALDO');
    expect(novo().registrarFalha('CREDENCIAL_INVALIDA', regras, T0)?.motivo).toBe(
      'CREDENCIAL_INVALIDA',
    );
  });

  it('sucesso zera as falhas só quando há o que zerar', () => {
    const provedor = novo();
    expect(provedor.registrarSucesso(T0)).toBe(false);
    provedor.registrarFalha('INDISPONIVEL', regras, T0);
    expect(provedor.registrarSucesso(T0)).toBe(true);
    expect(provedor.dados.falhasSeguidas).toBe(0);
  });

  it('alerta de saldo uma vez ao cruzar para baixo e rearma ao subir', () => {
    const provedor = novo();
    const usd = (centavos: bigint): Dinheiro => Dinheiro.deCentavos(centavos, 'USD');
    const brl = (centavos: bigint): Dinheiro => Dinheiro.deCentavos(centavos);
    expect(provedor.registrarSaldo(usd(2000n), brl(10_000n), 5000n, T0)).toBe(false);
    expect(provedor.registrarSaldo(usd(500n), brl(2700n), 5000n, depois(1))).toBe(true);
    expect(provedor.dados.alertaSaldoEnviadoEm).toEqual(depois(1));
    expect(provedor.registrarSaldo(usd(400n), brl(2000n), 5000n, depois(2))).toBe(false);
    expect(provedor.dados.alertaSaldoEnviadoEm).toEqual(depois(1));
    expect(provedor.registrarSaldo(usd(2000n), brl(10_000n), 5000n, depois(3))).toBe(false);
    expect(provedor.dados.alertaSaldoEnviadoEm).toBeNull();
    expect(provedor.dados.saldo).toEqual({
      centavos: 2000n,
      moeda: 'USD',
      brlCentavos: 10_000n,
      lidoEm: depois(3),
    });
  });
});
