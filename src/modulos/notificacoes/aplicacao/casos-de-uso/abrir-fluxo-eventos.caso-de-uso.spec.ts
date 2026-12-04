import { describe, expect, it } from '@jest/globals';
import { firstValueFrom, take, throwError, toArray } from 'rxjs';
import { ValidadorSessaoFalso } from '../../../../../test/falsos/notificacoes';
import { HubTempoRealFalso } from '../../../../../test/falsos/organizacoes';
import type { SituacaoFluxo } from '../portas/validador-sessao.porta';
import { AbrirFluxoEventosCasoDeUso, type MensagemFluxo } from './abrir-fluxo-eventos.caso-de-uso';

/** Batimento de 10 ms para o teste não esperar 25 s. */
const OPCOES = { sseBatimentoSegundos: 0.01, retencaoDias: 90 };
const ENTRADA = { usuarioId: 'u1', organizacaoId: 'org-1', tokenSessao: 'token' };

function abrir(hub: HubTempoRealFalso, respostas: (SituacaoFluxo | Error)[]) {
  return new AbrirFluxoEventosCasoDeUso(hub, new ValidadorSessaoFalso(respostas), OPCOES).executar(
    ENTRADA,
  );
}

describe('AbrirFluxoEventos (RF29 a RF31)', () => {
  it('entrega os eventos do usuário e da organização, nunca os de outro usuário (RF30)', async () => {
    const hub = new HubTempoRealFalso();
    const recebidas: MensagemFluxo[] = [];
    const inscricao = abrir(hub, ['VALIDA']).subscribe((mensagem) => recebidas.push(mensagem));

    await hub.publicar('org-1', {
      tipo: 'notificacao.criada',
      dados: { id: 'n1', usuarioId: 'u1' },
    });
    await hub.publicar('org-1', {
      tipo: 'notificacao.criada',
      dados: { id: 'n2', usuarioId: 'u2' },
    });
    await hub.publicar('org-1', { tipo: 'pedido.atualizado', dados: { id: 'p1' } });
    await hub.publicar('org-2', { tipo: 'pedido.atualizado', dados: { id: 'p2' } });
    inscricao.unsubscribe();

    expect(recebidas).toEqual([
      { id: 'evento-1', tipo: 'notificacao.criada', dados: { id: 'n1', usuarioId: 'u1' } },
      { id: 'evento-3', tipo: 'pedido.atualizado', dados: { id: 'p1' } },
    ]);
  });

  it('a cada batimento válido manda ping', async () => {
    const hub = new HubTempoRealFalso();
    const mensagens = await firstValueFrom(abrir(hub, ['VALIDA']).pipe(take(2), toArray()));
    expect(mensagens).toEqual([
      { tipo: 'ping', dados: {} },
      { tipo: 'ping', dados: {} },
    ]);
    expect(hub.assinantes).toBe(0);
  });

  it.each(['SESSAO', 'MEMBRO', 'ORGANIZACAO_TROCADA'] as const)(
    'revalidação %s manda sessao.encerrada e fecha o fluxo (RF31)',
    async (motivo) => {
      const hub = new HubTempoRealFalso();
      const mensagens = await firstValueFrom(abrir(hub, ['VALIDA', motivo]).pipe(toArray()));
      expect(mensagens).toEqual([
        { tipo: 'ping', dados: {} },
        { tipo: 'sessao.encerrada', dados: { motivo } },
      ]);
      expect(hub.assinantes).toBe(0);
    },
  );

  it('falha inesperada na revalidação fecha sem motivo, para o navegador reconectar', async () => {
    const hub = new HubTempoRealFalso();
    const mensagens = await firstValueFrom(abrir(hub, [new Error('redis fora')]).pipe(toArray()));
    expect(mensagens).toEqual([]);
    expect(hub.assinantes).toBe(0);
  });

  it('erro do hub chega ao cliente e cancelar a inscrição libera o hub', async () => {
    const hub = new HubTempoRealFalso();
    const inscricao = abrir(hub, ['VALIDA']).subscribe();
    expect(hub.assinantes).toBe(1);
    inscricao.unsubscribe();
    expect(hub.assinantes).toBe(0);

    const quebrado = { assinar: () => throwError(() => new Error('hub fora')) };
    const fluxo = new AbrirFluxoEventosCasoDeUso(
      quebrado,
      new ValidadorSessaoFalso(),
      OPCOES,
    ).executar(ENTRADA);
    await expect(firstValueFrom(fluxo)).rejects.toThrow('hub fora');
  });
});
