import { describe, expect, it } from '@jest/globals';
import { PinoLogger } from 'nestjs-pino';
import { CifradorFalso } from '../../../../test/falsos/identidade';
import type { MensagemEmail } from '../../../compartilhado/aplicacao/enviador-email.porta';
import { EnviarEmailCasoDeUso } from '../aplicacao/casos-de-uso/enviar-email.caso-de-uso';
import type { TarefaEmail } from '../aplicacao/portas/fila-email.porta';
import { EnviarEmailProcessador } from './enviar-email.processador';
import { FilaEmailBullmq } from './fila-email.bullmq';

const logger = new PinoLogger({ pinoHttp: { level: 'silent' } });

describe('EnviarEmailProcessador e FilaEmailBullmq', () => {
  it('valida o job e envia pelo caso de uso', async () => {
    const mensagens: MensagemEmail[] = [];
    const enviador = {
      enviar: (mensagem: MensagemEmail) => {
        mensagens.push(mensagem);
        return Promise.resolve({ idMensagem: 'm1' });
      },
    };
    const processador = new EnviarEmailProcessador(
      new EnviarEmailCasoDeUso(new CifradorFalso(), enviador, {}),
      logger,
    );
    const data: TarefaEmail = {
      modelo: 'SENHA_ALTERADA',
      para: 'a@b.com',
      parametros: { nome: 'A' },
      sensiveisCifrados: null,
    };

    expect(await processador.process({ id: 'email-SENHA_ALTERADA-1', data })).toEqual({
      idMensagem: 'm1',
    });
    expect(mensagens[0]?.para).toBe('a@b.com');
    await expect(
      processador.process({ id: 'x', data: { ...data, modelo: 'OUTRO' } }),
    ).rejects.toThrow();
    await expect(processador.process({ id: 'y', data: { ...data, extra: 1 } })).rejects.toThrow();
  });

  it('adiciona na fila com jobId, 5 tentativas e remoção depois de 1 h', async () => {
    const adicionados: unknown[][] = [];
    const fila = {
      add: (...args: unknown[]) => {
        adicionados.push(args);
        return Promise.resolve();
      },
    };
    const tarefa: TarefaEmail = {
      modelo: 'SENHA_ALTERADA',
      para: 'a@b.com',
      parametros: {},
      sensiveisCifrados: null,
    };
    await new FilaEmailBullmq(fila).adicionar('email-x', tarefa);
    expect(adicionados).toEqual([
      [
        'SENHA_ALTERADA',
        tarefa,
        { jobId: 'email-x', attempts: 5, removeOnComplete: { age: 3600 } },
      ],
    ]);
  });
});
