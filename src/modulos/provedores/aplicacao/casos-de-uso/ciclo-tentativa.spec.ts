import { beforeEach, describe, expect, it } from '@jest/globals';
import { AmbienteProvedores } from '../../../../../test/falsos/provedores.ambiente';
import {
  AGORA,
  type AdaptadorFalso,
  provedor,
  tentativa,
} from '../../../../../test/falsos/provedores.falsos';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { CodigoRecebidoEvento, TentativaEncerradaEvento } from '../../dominio/provedores.eventos';

const falha = (categoria: ErroProvedor['categoria']): ErroProvedor =>
  new ErroProvedor({ provedor: 'SMS24H', operacao: 'x', categoria });

describe('ciclo da tentativa no fornecedor', () => {
  let amb: AmbienteProvedores;
  let adaptador: AdaptadorFalso;

  beforeEach(async () => {
    amb = new AmbienteProvedores();
    await amb.provedores.salvar(provedor('SMS24H'));
    await amb.tentativas.inserir(tentativa());
    adaptador = amb.registro.adaptador('SMS24H');
  });

  describe('ConsultarEstadoTentativaCasoDeUso', () => {
    it('sem tentativa ou sem necessidade não chama o fornecedor', async () => {
      expect(await amb.consultarEstado.executar({ tentativaId: 'x', sequencia: 1 })).toBe(
        'SEM_TENTATIVA',
      );
      await amb.tentativas.salvar(tentativa({ status: 'CANCELADA' }));
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 1 })).toBe(
        'NAO_PRECISA',
      );
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: null })).toBe(
        'NAO_PRECISA',
      );
      expect(adaptador.operacoes).toEqual([]);
    });

    it('aguardando: reagenda a próxima consulta da cadeia', async () => {
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 3 })).toBe(
        'AGUARDANDO_CODIGO',
      );
      expect(amb.agendador.chamadas).toEqual([
        { tipo: 'consulta', tentativaId: 'tent-1', atrasoMs: 5000, sequencia: 4 },
      ]);
    });

    it('código recebido: registra, publica o evento e para a cadeia', async () => {
      adaptador.estado = { tipo: 'CODIGO_RECEBIDO', codigo: '123456', textoSms: 'texto' };
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 1 })).toBe(
        'CODIGO_RECEBIDO',
      );
      expect(amb.tentativas.obter('tent-1').dados).toMatchObject({
        status: 'CODIGO_RECEBIDO',
        codigo: '123456',
        textoSms: 'texto',
      });
      const evento = amb.publicador.eventos[0];
      expect(evento).toBeInstanceOf(CodigoRecebidoEvento);
      expect(evento).toMatchObject({ tentativaId: 'tent-1', primeiroCodigo: true });
      expect(JSON.stringify(evento)).not.toContain('123456');
      expect(amb.agendador.chamadas).toEqual([]);

      // Mesmo código de novo (webhook repetido): nada muda nem é publicado.
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: null })).toBe(
        'CODIGO_RECEBIDO',
      );
      expect(amb.publicador.eventos).toHaveLength(1);
    });

    it('encerrada pelo fornecedor: cancela e publica o encerramento', async () => {
      adaptador.estado = { tipo: 'ENCERRADA_PELO_PROVEDOR' };
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 1 })).toBe(
        'ENCERRADA_PELO_PROVEDOR',
      );
      expect(amb.tentativas.obter('tent-1').dados).toMatchObject({
        status: 'CANCELADA',
        motivoEncerramento: 'PROVEDOR',
      });
      expect(amb.publicador.eventos[0]).toBeInstanceOf(TentativaEncerradaEvento);
    });

    it('falha do fornecedor conta falha e continua a cadeia', async () => {
      adaptador.estado = falha('INDISPONIVEL');
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 1 })).toBe(
        'FALHOU',
      );
      expect(amb.provedores.porCodigo('SMS24H').dados.falhasSeguidas).toBe(1);
      expect(amb.agendador.chamadas).toHaveLength(1);
      adaptador.estado = new Error('bug');
      await expect(
        amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 1 }),
      ).rejects.toThrow('bug');
    });

    it('consulta de webhook não encadeia', async () => {
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: null })).toBe(
        'AGUARDANDO_CODIGO',
      );
      adaptador.estado = falha('LIMITE');
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: null })).toBe(
        'FALHOU',
      );
      expect(amb.agendador.chamadas).toEqual([]);
    });

    it('respeita o teto de consultas por minuto do fornecedor', async () => {
      adaptador.caps = { ...adaptador.caps, limiteConsultasPorMinuto: 10 };
      amb.limitador.permitido = false;
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 1 })).toBe(
        'LIMITADA',
      );
      expect(amb.limitador.chaves).toEqual(['provedores:SMS24H']);
      expect(amb.agendador.chamadas[0]).toMatchObject({ atrasoMs: 30_000, sequencia: 2 });
      expect(adaptador.operacoes).toEqual([]);
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: null })).toBe(
        'LIMITADA',
      );
      amb.limitador.permitido = true;
      expect(await amb.consultarEstado.executar({ tentativaId: 'tent-1', sequencia: 1 })).toBe(
        'AGUARDANDO_CODIGO',
      );
    });
  });

  describe('EncerrarTentativaPeloProvedor e RegistrarCodigo', () => {
    it('ignoram tentativa inexistente', async () => {
      expect(await amb.encerrar.executar('x')).toBe(false);
      expect(
        await amb.registrarCodigo.executar({ tentativaId: 'x', codigo: '1', textoSms: null }),
      ).toEqual({ mudou: false, primeiroCodigo: false });
    });

    it('encerrar pendente não publica e encerrar concluída não muda', async () => {
      await amb.tentativas.salvar(
        tentativa({ status: 'CANCELAMENTO_PENDENTE', motivoEncerramento: 'CLIENTE' }),
      );
      expect(await amb.encerrar.executar('tent-1')).toBe(true);
      expect(amb.publicador.eventos).toEqual([]);
      expect(await amb.encerrar.executar('tent-1')).toBe(false);
    });
  });

  describe('CancelarTentativaCasoDeUso', () => {
    it('cancela no fornecedor', async () => {
      expect(await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).toEqual({
        resultado: 'CANCELADA',
      });
      expect(amb.tentativas.obter('tent-1').dados).toMatchObject({
        status: 'CANCELADA',
        motivoEncerramento: 'CLIENTE',
      });
    });

    it('tentativa inexistente é 404; com código responde CODIGO_JA_RECEBIDO', async () => {
      await expect(
        amb.cancelar.executar({ tentativaId: 'x', motivo: 'CLIENTE' }),
      ).rejects.toMatchObject({ codigo: 'PROVEDORES_TENTATIVA_NAO_ENCONTRADA' });
      await amb.tentativas.salvar(tentativa({ status: 'CONCLUIDA' }));
      expect(await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).toEqual({
        resultado: 'CODIGO_JA_RECEBIDO',
      });
    });

    it('tentativa já encerrada ou sem número volta CANCELADA sem chamar o fornecedor', async () => {
      await amb.tentativas.salvar(tentativa({ status: 'FALHOU' }));
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'TROCA' })).resultado,
      ).toBe('CANCELADA');
      expect(adaptador.operacoes).toEqual([]);
    });

    it('cedo demais: fica pendente e agenda depois do tempo mínimo', async () => {
      adaptador.cancelamento = 'AINDA_NAO_PERMITIDO';
      amb.relogio.avancarSegundos(30);
      expect(await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'TROCA' })).toEqual({
        resultado: 'CANCELAMENTO_PENDENTE',
      });
      expect(amb.tentativas.obter('tent-1').status).toBe('CANCELAMENTO_PENDENTE');
      expect(amb.agendador.chamadas).toEqual([
        { tipo: 'cancelamento', tentativaId: 'tent-1', motivo: 'TROCA', atrasoMs: 91_000 },
      ]);
    });

    it('pendente repetido depois do tempo mínimo usa o intervalo de repetição', async () => {
      await amb.tentativas.salvar(
        tentativa({ status: 'CANCELAMENTO_PENDENTE', motivoEncerramento: 'TROCA' }),
      );
      adaptador.cancelamento = 'AINDA_NAO_PERMITIDO';
      amb.relogio.avancarSegundos(200);
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'TROCA' })).resultado,
      ).toBe('CANCELAMENTO_PENDENTE');
      // O job que respondeu "ainda não" termina; a próxima repetição é um job novo.
      expect(amb.agendador.chamadas).toEqual([
        { tipo: 'cancelamento', tentativaId: 'tent-1', motivo: 'TROCA', atrasoMs: 30_000 },
      ]);
    });

    it('pendente fora do prazo do fornecedor é cancelado localmente', async () => {
      await amb.tentativas.salvar(
        tentativa({ status: 'CANCELAMENTO_PENDENTE', motivoEncerramento: 'CLIENTE' }),
      );
      amb.relogio.avancarSegundos(1300);
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'EXPIRACAO' })).resultado,
      ).toBe('CANCELADA');
      expect(amb.tentativas.obter('tent-1').dados.motivoEncerramento).toBe('CLIENTE');
      expect(adaptador.operacoes).toEqual([]);
    });

    it('fornecedor recusa de vez: encerra só do nosso lado, sem agendar de novo', async () => {
      adaptador.cancelamento = 'NAO_CANCELAVEL';
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).resultado,
      ).toBe('CANCELADA');
      expect(amb.tentativas.obter('tent-1').dados.status).toBe('CANCELADA');
    });

    it('fornecedor recusa de vez mas o código já chegou: registra o código', async () => {
      adaptador.cancelamento = 'NAO_CANCELAVEL';
      adaptador.estado = { tipo: 'CODIGO_RECEBIDO', codigo: '112233', textoSms: null };
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).resultado,
      ).toBe('CODIGO_JA_RECEBIDO');
      expect(amb.tentativas.obter('tent-1').dados.codigo).toBe('112233');
    });

    it('fornecedor diz que já há código: registra o código lido', async () => {
      adaptador.cancelamento = 'CODIGO_JA_RECEBIDO';
      adaptador.estado = { tipo: 'CODIGO_RECEBIDO', codigo: '654321', textoSms: null };
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).resultado,
      ).toBe('CODIGO_JA_RECEBIDO');
      expect(amb.tentativas.obter('tent-1').dados.codigo).toBe('654321');
    });

    it('fornecedor diz que há código mas a leitura não traz: fica pendente', async () => {
      adaptador.cancelamento = 'CODIGO_JA_RECEBIDO';
      adaptador.estado = falha('INDISPONIVEL');
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).resultado,
      ).toBe('CANCELAMENTO_PENDENTE');
      amb.relogio.avancarSegundos(200);
      adaptador.estado = new Error('bug');
      await amb.tentativas.salvar(tentativa());
      await expect(
        amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' }),
      ).rejects.toThrow('bug');
    });

    it('falha do fornecedor: confere o código e senão fica pendente', async () => {
      adaptador.cancelamento = falha('INDISPONIVEL');
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).resultado,
      ).toBe('CANCELAMENTO_PENDENTE');
      expect(amb.provedores.porCodigo('SMS24H').dados.falhasSeguidas).toBe(1);

      await amb.tentativas.salvar(tentativa());
      adaptador.estado = { tipo: 'CODIGO_RECEBIDO', codigo: '111', textoSms: null };
      expect(
        (await amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' })).resultado,
      ).toBe('CODIGO_JA_RECEBIDO');
    });

    it('em segundo plano, falha temporária sobe para o BullMQ repetir', async () => {
      adaptador.cancelamento = falha('LIMITE');
      await expect(
        amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE', emSegundoPlano: true }),
      ).rejects.toBeInstanceOf(ErroProvedor);
      adaptador.cancelamento = falha('CREDENCIAL_INVALIDA');
      expect(
        (
          await amb.cancelar.executar({
            tentativaId: 'tent-1',
            motivo: 'CLIENTE',
            emSegundoPlano: true,
          })
        ).resultado,
      ).toBe('CANCELAMENTO_PENDENTE');
      adaptador.cancelamento = new Error('bug');
      await expect(
        amb.cancelar.executar({ tentativaId: 'tent-1', motivo: 'CLIENTE' }),
      ).rejects.toThrow('bug');
    });
  });

  describe('ConcluirTentativaCasoDeUso', () => {
    beforeEach(async () => {
      await amb.tentativas.salvar(tentativa({ status: 'CODIGO_RECEBIDO', codigo: '1' }));
    });

    it('conclui no fornecedor e localmente; repetir é idempotente', async () => {
      expect(await amb.concluir.executar({ tentativaId: 'tent-1' })).toEqual({
        resultado: 'CONCLUIDA',
      });
      expect(amb.tentativas.obter('tent-1').status).toBe('CONCLUIDA');
      expect(await amb.concluir.executar({ tentativaId: 'tent-1' })).toEqual({
        resultado: 'CONCLUIDA',
      });
      expect(adaptador.operacoes).toEqual(['concluir']);
    });

    it('sem código não conclui; inexistente é 404', async () => {
      await amb.tentativas.salvar(tentativa());
      expect((await amb.concluir.executar({ tentativaId: 'tent-1' })).resultado).toBe('SEM_CODIGO');
      await expect(amb.concluir.executar({ tentativaId: 'x' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_TENTATIVA_NAO_ENCONTRADA',
      });
    });

    it('falha do fornecedor agenda a repetição; em segundo plano sobe o erro', async () => {
      adaptador.conclusao = falha('INDISPONIVEL');
      expect((await amb.concluir.executar({ tentativaId: 'tent-1' })).resultado).toBe(
        'CONCLUSAO_PENDENTE',
      );
      expect(amb.agendador.chamadas).toEqual([
        { tipo: 'conclusao', tentativaId: 'tent-1', atrasoMs: 30_000 },
      ]);
      await expect(
        amb.concluir.executar({ tentativaId: 'tent-1', emSegundoPlano: true }),
      ).rejects.toBeInstanceOf(ErroProvedor);
      adaptador.conclusao = new Error('bug');
      await expect(amb.concluir.executar({ tentativaId: 'tent-1' })).rejects.toThrow('bug');
    });
  });

  describe('PedirNovoSmsCasoDeUso', () => {
    beforeEach(async () => {
      await amb.tentativas.salvar(
        tentativa({ status: 'CODIGO_RECEBIDO', codigo: '1', codigoAtualizadoEm: AGORA }),
      );
      amb.relogio.avancarSegundos(60);
    });

    it('pede o novo SMS, soma o custo estimado e reinicia a cadeia de consultas', async () => {
      const resultado = await amb.novoSms.executar({ tentativaId: 'tent-1' });
      expect(resultado.novoSmsSolicitadoEm).toEqual(amb.relogio.agora());
      expect(amb.tentativas.obter('tent-1').dados.custoAdicionalBrlCentavos).toBe(30n);
      expect(amb.agendador.chamadas).toEqual([
        {
          tipo: 'consulta',
          tentativaId: 'tent-1',
          atrasoMs: 5000,
          sequencia: amb.relogio.agora().getTime(),
        },
      ]);
    });

    it('recusa quando o fornecedor não suporta, fora do estado ou sem número', async () => {
      adaptador.caps = { ...adaptador.caps, suportaNovoSms: false };
      await expect(amb.novoSms.executar({ tentativaId: 'tent-1' })).rejects.toMatchObject({
        contexto: { motivo: 'NAO_SUPORTADO' },
      });
      adaptador.caps = { ...adaptador.caps, suportaNovoSms: true };
      await amb.tentativas.salvar(tentativa());
      await expect(amb.novoSms.executar({ tentativaId: 'tent-1' })).rejects.toMatchObject({
        contexto: { motivo: 'ESTADO' },
      });
      await amb.tentativas.salvar(tentativa({ referenciaExterna: null }));
      await expect(amb.novoSms.executar({ tentativaId: 'tent-1' })).rejects.toMatchObject({
        contexto: { motivo: 'SEM_NUMERO' },
      });
      await expect(amb.novoSms.executar({ tentativaId: 'x' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_TENTATIVA_NAO_ENCONTRADA',
      });
    });

    it('falha do fornecedor vira erro de integração e conta falha', async () => {
      adaptador.novoSms = falha('INDISPONIVEL');
      await expect(amb.novoSms.executar({ tentativaId: 'tent-1' })).rejects.toMatchObject({
        codigo: 'PROVEDORES_INTEGRACAO_INDISPONIVEL',
      });
      expect(amb.provedores.porCodigo('SMS24H').dados.falhasSeguidas).toBe(1);
      adaptador.novoSms = new Error('bug');
      await expect(amb.novoSms.executar({ tentativaId: 'tent-1' })).rejects.toThrow('bug');
    });

    it('estado mudou entre a chamada e a gravação: recusa', async () => {
      adaptador.novoSms = async (): Promise<undefined> => {
        await amb.tentativas.salvar(tentativa({ status: 'CANCELADA' }));
        return undefined;
      };
      await expect(amb.novoSms.executar({ tentativaId: 'tent-1' })).rejects.toMatchObject({
        contexto: { motivo: 'ESTADO' },
      });
    });

    it('sem custo conhecido o adicional é zero', async () => {
      await amb.tentativas.salvar(
        tentativa({ status: 'CODIGO_RECEBIDO', codigo: '1', custoBrlCentavos: null }),
      );
      await amb.novoSms.executar({ tentativaId: 'tent-1' });
      expect(amb.tentativas.obter('tent-1').dados.custoAdicionalBrlCentavos).toBe(0n);
    });
  });
});
