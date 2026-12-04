import { beforeEach, describe, expect, it } from '@jest/globals';
import { AmbienteProvedores } from '../../../../../test/falsos/provedores.ambiente';
import { AGORA, provedor, tentativa } from '../../../../../test/falsos/provedores.falsos';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroProvedor } from '../../dominio/erro-provedor';

const falha = (categoria: ErroProvedor['categoria']): ErroProvedor =>
  new ErroProvedor({ provedor: 'SVN', operacao: 'x', categoria });

describe('rotinas periódicas do módulo provedores', () => {
  let amb: AmbienteProvedores;

  beforeEach(() => {
    amb = new AmbienteProvedores();
  });

  describe('AtualizarOfertasCasoDeUso', () => {
    it('sem provedor elegível não faz nada', async () => {
      expect(await amb.atualizarOfertas.executar()).toEqual({ atualizados: [], falhas: [] });
    });

    it('grava oferta em reais pela cotação e a taxa de cada provedor', async () => {
      await amb.provedores.salvar(provedor('SVN'));
      await amb.provedores.salvar(provedor('SMS24H'));
      await amb.provedores.salvar(provedor('CHIPSMS', { ativo: false }));
      amb.registro.adaptador('SVN').oferta = {
        disponivel: true,
        quantidade: 7,
        custo: Dinheiro.deCentavos(100n, 'USD'),
        custoPremium: Dinheiro.deCentavos(200n, 'USD'),
        taxaDeclarada: 85,
      };
      amb.registro.adaptador('SMS24H').oferta = falha('INDISPONIVEL');
      amb.tentativas.estatisticas.set('prov-sms24h', {
        tentativas: 30,
        comCodigo: 27,
        semCodigo: 3,
        custoSemCodigoBrlCentavos: 900n,
      });

      expect(await amb.atualizarOfertas.executar()).toEqual({
        atualizados: ['SVN'],
        falhas: ['SMS24H'],
      });
      expect(amb.cache.ofertas.get('SVN')).toEqual({
        disponivel: true,
        quantidade: 7,
        custoCentavos: 100n,
        moeda: 'USD',
        custoBrlCentavos: 543n,
        custoPremiumCentavos: 200n,
        custoPremiumBrlCentavos: 1086n,
        cotacaoMicro: 5_430_000n,
        atualizadaEm: AGORA,
      });
      expect(amb.cache.ofertas.has('SMS24H')).toBe(false);
      expect(amb.cache.taxas.get('SVN')).toEqual({
        percentual: 85,
        amostra: 0,
        origem: 'DECLARADA',
      });
      expect(amb.cache.taxas.get('SMS24H')).toEqual({
        percentual: 90,
        amostra: 30,
        origem: 'MEDIDA',
      });
      expect(amb.cache.ttls.every((ttl) => ttl === 120)).toBe(true);
      expect(amb.provedores.porCodigo('SMS24H').dados.falhasSeguidas).toBe(1);
    });

    it('oferta em real não guarda cotação; erro fora do fornecedor sobe', async () => {
      await amb.provedores.salvar(provedor('SMS24H'));
      await amb.atualizarOfertas.executar();
      expect(amb.cache.ofertas.get('SMS24H')).toMatchObject({
        cotacaoMicro: null,
        custoPremiumBrlCentavos: null,
      });
      amb.registro.adaptador('SMS24H').oferta = new Error('bug');
      await expect(amb.atualizarOfertas.executar()).rejects.toThrow('bug');
    });
  });

  describe('AtualizarSaldosCasoDeUso', () => {
    it('lê o saldo dos ativos, converte e alerta uma vez abaixo do limite', async () => {
      await amb.provedores.salvar(provedor('SVN'));
      await amb.provedores.salvar(provedor('SMS24H'));
      await amb.provedores.salvar(provedor('CHIPSMS', { ativo: false }));
      amb.registro.adaptador('SVN').saldo = Dinheiro.deCentavos(500n, 'USD');
      amb.registro.adaptador('SMS24H').saldo = falha('CREDENCIAL_INVALIDA');

      expect(await amb.atualizarSaldos.executar()).toEqual([
        { codigo: 'SVN', saldoCentavos: 500n, saldoBrlCentavos: 2715n, alertaEnviado: true },
      ]);
      expect(amb.notificador.avisos.map((aviso) => aviso.mensagem).sort()).toEqual([
        'O provedor sms24h saiu do roteamento por 10 min: credencial inválida',
        'Saldo baixo no provedor SMS Verification Number: R$ 27,15',
      ]);
      expect(amb.provedores.porCodigo('SVN').dados.saldo?.brlCentavos).toBe(2715n);

      await amb.atualizarSaldos.executar();
      expect(amb.notificador.avisos).toHaveLength(2);
    });

    it('atualização de um provedor só: erro vira 502 e sem linha vira credencial ausente', async () => {
      await amb.provedores.salvar(provedor('SVN'));
      expect(await amb.atualizarSaldos.executar({ codigo: 'SVN' })).toHaveLength(1);
      amb.registro.adaptador('SVN').saldo = falha('INDISPONIVEL');
      await expect(amb.atualizarSaldos.executar({ codigo: 'SVN' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_INTEGRACAO_INDISPONIVEL',
      });
      await expect(amb.atualizarSaldos.executar({ codigo: 'CHIPSMS' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_CREDENCIAL_AUSENTE',
      });
      await expect(amb.atualizarSaldos.executar({ codigo: 'X' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_PROVEDOR_NAO_ENCONTRADO',
      });
      amb.registro.adaptador('SVN').saldo = new Error('bug');
      await expect(amb.atualizarSaldos.executar({ codigo: 'SVN' })).rejects.toThrow('bug');
    });

    it('linha apagada no meio da leitura não grava nem alerta', async () => {
      await amb.provedores.salvar(provedor('SVN'));
      amb.registro.adaptador('SVN').saldo = async (): Promise<Dinheiro> => {
        amb.provedores.linhas.clear();
        return Promise.resolve(Dinheiro.zero('USD'));
      };
      expect((await amb.atualizarSaldos.executar({ codigo: 'SVN' }))[0]?.alertaEnviado).toBe(false);
    });
  });

  describe('VarrerTentativasCasoDeUso', () => {
    it('trata compra presa, pendências sem job e prazo vencido', async () => {
      const antiga = new Date(AGORA.getTime() - 200_000);
      const comprando = tentativa({ id: 'comprando', status: 'COMPRANDO', criadoEm: antiga });
      const comprandoRecente = tentativa({ id: 'recente', status: 'COMPRANDO' });
      const pendente = tentativa({
        id: 'pendente',
        status: 'CANCELAMENTO_PENDENTE',
        motivoEncerramento: 'TROCA',
      });
      const pendenteSemMotivo = tentativa({ id: 'pendente2', status: 'CANCELAMENTO_PENDENTE' });
      const pendenteComJob = tentativa({ id: 'pendente3', status: 'CANCELAMENTO_PENDENTE' });
      const aguardando = tentativa({ id: 'aguardando' });
      const aguardandoComJob = tentativa({ id: 'aguardando2' });
      const vencida = tentativa({
        id: 'vencida',
        prazoMaximoProvedorEm: new Date(AGORA.getTime() - 61_000),
      });
      const quaseVencida = tentativa({
        id: 'quase',
        prazoMaximoProvedorEm: new Date(AGORA.getTime() - 59_000),
      });
      const comCodigo = tentativa({ id: 'codigo', status: 'CODIGO_RECEBIDO' });
      for (const item of [
        comprando,
        comprandoRecente,
        pendente,
        pendenteSemMotivo,
        pendenteComJob,
        aguardando,
        aguardandoComJob,
        vencida,
        quaseVencida,
        comCodigo,
      ]) {
        await amb.tentativas.inserir(item);
      }
      amb.agendador.comJob.cancelamento.add('pendente3');
      amb.agendador.comJob.consulta.add('aguardando2');

      expect(await amb.varrer.executar()).toEqual({
        incertas: 1,
        consultasReagendadas: 1,
        cancelamentosReagendados: 2,
        encerradasPorPrazo: 1,
      });
      expect(amb.tentativas.obter('comprando').status).toBe('INCERTA');
      expect(amb.tentativas.obter('vencida').dados.motivoEncerramento).toBe('PROVEDOR');
      expect(amb.agendador.chamadas).toEqual([
        { tipo: 'cancelamento', tentativaId: 'pendente', motivo: 'TROCA', atrasoMs: 0 },
        { tipo: 'cancelamento', tentativaId: 'pendente2', motivo: 'EXPIRACAO', atrasoMs: 0 },
        { tipo: 'consulta', tentativaId: 'aguardando', atrasoMs: 0, sequencia: AGORA.getTime() },
      ]);
    });

    it('compra presa que mudou de estado não conta; encerrada no meio não conta', async () => {
      await amb.tentativas.inserir(
        tentativa({ id: 'c', status: 'COMPRANDO', criadoEm: new Date(0) }),
      );
      await amb.tentativas.inserir(
        tentativa({ id: 'v', prazoMaximoProvedorEm: new Date(AGORA.getTime() - 61_000) }),
      );
      const original = amb.tentativas.bloquearPorId.bind(amb.tentativas);
      amb.tentativas.bloquearPorId = async (id: string) => {
        const lida = await original(id);
        return lida === null ? null : tentativa({ id, status: 'CANCELADA' });
      };
      expect(await amb.varrer.executar()).toMatchObject({ incertas: 0, encerradasPorPrazo: 0 });
    });
  });

  it('LimparCodigosAntigos apaga antes da retenção', async () => {
    expect(await amb.limpar.executar()).toEqual({ apagadas: 2 });
    expect(amb.tentativas.ultimoLimiteLimpeza).toEqual(new Date(AGORA.getTime() - 30 * 86_400_000));
  });
});
