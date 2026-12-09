import { describe, expect, it } from '@jest/globals';
import { CifradorFalso, TransacaoFalsa } from '../../../../../test/falsos/identidade';
import type { MensagemEmail } from '../../../../compartilhado/aplicacao/enviador-email.porta';
import type { FilaEmailPorta, TarefaEmail } from '../portas/fila-email.porta';
import { EnfileirarEmailCasoDeUso } from './enfileirar-email.caso-de-uso';
import { EnviarEmailCasoDeUso } from './enviar-email.caso-de-uso';

class FilaMemoria implements FilaEmailPorta {
  readonly tarefas: { idTarefa: string; tarefa: TarefaEmail }[] = [];
  adicionar(idTarefa: string, tarefa: TarefaEmail): Promise<void> {
    this.tarefas.push({ idTarefa, tarefa });
    return Promise.resolve();
  }
}

const MARCA = { logoUrl: 'http://localhost:5180/email/logo.png' };

class EnviadorMemoria {
  readonly mensagens: MensagemEmail[] = [];
  enviar(mensagem: MensagemEmail): Promise<{ idMensagem: string }> {
    this.mensagens.push(mensagem);
    return Promise.resolve({ idMensagem: `m${String(this.mensagens.length)}` });
  }
}

describe('fila de e-mail', () => {
  const cifrador = new CifradorFalso();

  it('enfileira só depois do commit, com o link cifrado e jobId estável', async () => {
    const fila = new FilaMemoria();
    const transacao = new TransacaoFalsa();
    const enfileirar = new EnfileirarEmailCasoDeUso(fila, cifrador, transacao);

    await transacao.emTransacao(async () => {
      await enfileirar.executar({
        modelo: 'CONFIRMACAO_EMAIL',
        para: 'ana@exemplo.com',
        idAssunto: 'tok-1',
        parametros: { nome: 'Ana' },
        parametrosSensiveis: { link: 'http://app/confirmar-email?token=SEGREDO' },
      });
      expect(fila.tarefas).toHaveLength(0);
    });

    expect(fila.tarefas).toHaveLength(1);
    const [item] = fila.tarefas;
    expect(item?.idTarefa).toBe('email-CONFIRMACAO_EMAIL-tok-1');
    expect(JSON.stringify(item?.tarefa)).not.toContain('SEGREDO');

    const enviador = new EnviadorMemoria();
    const enviar = new EnviarEmailCasoDeUso(cifrador, enviador, MARCA);
    if (item === undefined) throw new Error('sem tarefa');
    expect(await enviar.executar(item)).toEqual({ idMensagem: 'm1' });
    expect(enviador.mensagens[0]?.para).toBe('ana@exemplo.com');
    expect(enviador.mensagens[0]?.texto).toContain('token=SEGREDO');
    expect(enviador.mensagens[0]?.html).toContain('src="http://localhost:5180/email/logo.png"');
  });

  it('em rollback nada é enfileirado; sem parâmetros sensíveis não cifra nada', async () => {
    const fila = new FilaMemoria();
    const transacao = new TransacaoFalsa();
    const enfileirar = new EnfileirarEmailCasoDeUso(fila, cifrador, transacao);
    await expect(
      transacao.emTransacao(async () => {
        await enfileirar.executar({
          modelo: 'SENHA_ALTERADA',
          para: 'a@b.com',
          idAssunto: 'x',
          parametros: { nome: 'A' },
        });
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(fila.tarefas).toHaveLength(0);

    await enfileirar.executar({
      modelo: 'SENHA_ALTERADA',
      para: 'a@b.com',
      idAssunto: 'y',
      parametros: { nome: 'A' },
    });
    expect(fila.tarefas[0]?.tarefa.sensiveisCifrados).toBeNull();
  });

  it('não decifra com o id de outro job nem aceita sensíveis fora do formato', async () => {
    const enviar = new EnviarEmailCasoDeUso(cifrador, new EnviadorMemoria(), MARCA);
    const tarefa: TarefaEmail = {
      modelo: 'REDEFINICAO_SENHA',
      para: 'a@b.com',
      parametros: { nome: 'A' },
      sensiveisCifrados: cifrador.cifrar('{"link":"x"}', 'email:outro'),
    };
    await expect(enviar.executar({ idTarefa: 'meu', tarefa })).rejects.toThrow();
    for (const conteudo of ['[1]', '{"link":1}', 'null']) {
      await expect(
        enviar.executar({
          idTarefa: 'meu',
          tarefa: { ...tarefa, sensiveisCifrados: cifrador.cifrar(conteudo, 'email:meu') },
        }),
      ).rejects.toThrow('parâmetros sensíveis inválidos');
    }
  });
});
