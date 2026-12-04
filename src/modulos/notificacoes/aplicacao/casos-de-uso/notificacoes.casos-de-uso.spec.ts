import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from '../../../../../test/falsos/identidade';
import { DestinatariosFalsos, NotificacoesMemoria } from '../../../../../test/falsos/notificacoes';
import { HubTempoRealFalso } from '../../../../../test/falsos/organizacoes';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { ErroNotificacaoInvalida } from '../../dominio/notificacao.entidade';
import type { OpcoesNotificacoes } from '../opcoes-notificacoes';
import {
  CriarNotificacaoCasoDeUso,
  type EntradaCriarNotificacao,
} from './criar-notificacao.caso-de-uso';
import {
  LimparNotificacoesAntigasCasoDeUso,
  LOTE_LIMPEZA,
} from './limpar-notificacoes-antigas.caso-de-uso';
import { ListarNotificacoesCasoDeUso } from './listar-notificacoes.caso-de-uso';
import { MarcarNotificacaoLidaCasoDeUso } from './marcar-notificacao-lida.caso-de-uso';
import { MarcarTodasNotificacoesLidasCasoDeUso } from './marcar-todas-notificacoes-lidas.caso-de-uso';

const OPCOES: OpcoesNotificacoes = { sseBatimentoSegundos: 25, retencaoDias: 90 };

describe('casos de uso das notificações no app (spec 003)', () => {
  let repositorio: NotificacoesMemoria;
  let destinatarios: DestinatariosFalsos;
  let transacao: TransacaoFalsa;
  let hub: HubTempoRealFalso;
  let relogio: RelogioFalso;
  let criar: CriarNotificacaoCasoDeUso;

  const entrada = (mudancas: Partial<EntradaCriarNotificacao> = {}): EntradaCriarNotificacao => ({
    organizacaoId: 'org-1',
    tipo: 'pedido.codigo_recebido',
    titulo: 'Código recebido',
    mensagem: 'O pedido recebeu um código.',
    link: '/pedidos/p1',
    referencia: { tipo: 'pedido', id: 'p1' },
    destinatarios: { usuarioIds: ['u1'] },
    ...mudancas,
  });

  beforeEach(() => {
    repositorio = new NotificacoesMemoria();
    destinatarios = new DestinatariosFalsos();
    transacao = new TransacaoFalsa();
    hub = new HubTempoRealFalso();
    relogio = new RelogioFalso();
    criar = new CriarNotificacaoCasoDeUso(
      repositorio,
      destinatarios,
      transacao,
      hub,
      new GeradorIdSequencial(),
      relogio,
    );
    destinatarios.membrosAtivosPorOrganizacao.set('org-1', new Set(['u1', 'u2']));
    destinatarios.usuariosAtivosIds.add('u1');
    destinatarios.usuariosAtivosIds.add('u9');
  });

  describe('CriarNotificacao', () => {
    it('cria só para membros ativos, sem repetir, e publica depois do commit (fluxo 7)', async () => {
      const resultado = await criar.executar(
        entrada({ destinatarios: { usuarioIds: ['u1', 'u1', 'u2', 'u-fora'] } }),
      );

      expect(resultado).toEqual({ criadas: 2 });
      expect(repositorio.itens.size).toBe(2);
      expect(transacao.confirmadas).toBe(1);
      expect(hub.publicados).toEqual([
        {
          organizacaoId: 'org-1',
          evento: {
            tipo: 'notificacao.criada',
            dados: { id: expect.any(String), usuarioId: 'u1' },
          },
        },
        {
          organizacaoId: 'org-1',
          evento: {
            tipo: 'notificacao.criada',
            dados: { id: expect.any(String), usuarioId: 'u2' },
          },
        },
      ]);
    });

    it('ignora duplicata pela chave e não publica de novo (RF24)', async () => {
      await criar.executar(entrada());
      const repetida = await criar.executar(entrada());

      expect(repetida).toEqual({ criadas: 0 });
      expect(repositorio.itens.size).toBe(1);
      expect(hub.publicados).toHaveLength(1);

      await criar.executar(entrada({ chaveDeduplicacao: 'outra' }));
      expect(repositorio.itens.size).toBe(2);
    });

    it('resolve destinatários por permissão na organização', async () => {
      destinatarios.porPermissao.set('org-1:carteira:ler-extrato', ['u2']);
      expect(
        await criar.executar(entrada({ destinatarios: { permissao: 'carteira:ler-extrato' } })),
      ).toEqual({ criadas: 1 });
      expect(repositorio.daUsuario('u2')).toHaveLength(1);
    });

    it('permissão sem organização é erro de programação', async () => {
      await expect(
        criar.executar(
          entrada({ organizacaoId: null, destinatarios: { permissao: 'carteira:ler-extrato' } }),
        ),
      ).rejects.toThrow(ErroNotificacaoInvalida);
      expect(repositorio.itens.size).toBe(0);
    });

    it('notificação da plataforma vai para usuários ativos e não passa pelo SSE (ADR-007)', async () => {
      destinatarios.porPerfil.set('SUPER_ADMIN', ['u-super']);
      expect(
        await criar.executar(
          entrada({ organizacaoId: null, destinatarios: { perfilPlataforma: 'SUPER_ADMIN' } }),
        ),
      ).toEqual({ criadas: 1 });
      expect(
        await criar.executar(
          entrada({ organizacaoId: null, destinatarios: { usuarioIds: ['u9', 'u-bloqueado'] } }),
        ),
      ).toEqual({ criadas: 1 });
      expect(repositorio.daUsuario('u9')[0]?.organizacaoId).toBeNull();
      expect(hub.publicados).toHaveLength(0);
    });

    it('sem destinatários não grava nem publica', async () => {
      expect(await criar.executar(entrada({ destinatarios: { usuarioIds: [] } }))).toEqual({
        criadas: 0,
      });
      expect(await criar.executar(entrada({ destinatarios: { usuarioIds: ['u-fora'] } }))).toEqual({
        criadas: 0,
      });
      expect(hub.publicados).toHaveLength(0);
    });

    it('participa da transação de quem chama: só publica no commit externo', async () => {
      await expect(
        transacao.emTransacao(async () => {
          await criar.executar(entrada());
          expect(hub.publicados).toHaveLength(0);
          throw new Error('falhou depois');
        }),
      ).rejects.toThrow('falhou depois');
      expect(hub.publicados).toHaveLength(0);
    });

    it('sem link nem chave própria usa os padrões', async () => {
      const { link, ...semLink } = entrada();
      expect(link).toBe('/pedidos/p1');
      await criar.executar(semLink);
      const props = repositorio.daUsuario('u1')[0]?.paraProps();
      expect(props?.link).toBeNull();
      expect(props?.chaveDeduplicacao).toBe('pedido.codigo_recebido:pedido:p1');
    });
  });

  describe('listar e marcar como lida', () => {
    beforeEach(async () => {
      destinatarios.membrosAtivosPorOrganizacao.set('org-2', new Set(['u1']));
      await criar.executar(entrada({ referencia: { tipo: 'pedido', id: 'p1' } }));
      relogio.avancar(60);
      await criar.executar(entrada({ referencia: { tipo: 'pedido', id: 'p2' } }));
      relogio.avancar(60);
      await criar.executar(
        entrada({ organizacaoId: 'org-2', referencia: { tipo: 'pedido', id: 'p3' } }),
      );
      relogio.avancar(60);
      await criar.executar(
        entrada({ organizacaoId: null, referencia: { tipo: 'aviso', id: 'a1' } }),
      );
    });

    it('lista as da organização ativa e as da plataforma, mais novas primeiro (RF25)', async () => {
      const listar = new ListarNotificacoesCasoDeUso(repositorio);
      const pagina = await listar.executar({
        usuarioId: 'u1',
        organizacaoId: 'org-1',
        pagina: 1,
        tamanho: 2,
        apenasNaoLidas: false,
      });

      expect(pagina.total).toBe(3);
      expect(pagina.totalNaoLidas).toBe(3);
      expect(pagina.pagina).toBe(1);
      expect(pagina.tamanho).toBe(2);
      expect(pagina.itens.map((item) => item.organizacaoId)).toEqual([null, 'org-1']);
      expect(pagina.itens[0]).toMatchObject({ lida: false, lidaEm: null, link: '/pedidos/p1' });
    });

    it('marca uma do próprio usuário; de outro ou inexistente dá 404 (RF26)', async () => {
      const marcar = new MarcarNotificacaoLidaCasoDeUso(repositorio, relogio);
      const [notificacao] = repositorio.daUsuario('u1');
      if (notificacao === undefined) throw new Error('sem notificação');

      await marcar.executar({ usuarioId: 'u1', notificacaoId: notificacao.id });
      expect(repositorio.itens.get(notificacao.id)?.paraProps().lidaEm).toEqual(relogio.agora());

      for (const entradaMarcar of [
        { usuarioId: 'u2', notificacaoId: notificacao.id },
        { usuarioId: 'u1', notificacaoId: 'nao-existe' },
      ]) {
        const erro = await marcar.executar(entradaMarcar).catch((e: unknown) => e);
        expect(erro).toBeInstanceOf(ErroDominio);
        expect((erro as ErroDominio).codigo).toBe('NOTIFICACAO_NAO_ENCONTRADA');
      }
    });

    it('marca todas do escopo e a lista de não lidas fica vazia (RF26)', async () => {
      const todas = new MarcarTodasNotificacoesLidasCasoDeUso(repositorio, relogio);
      expect(await todas.executar({ usuarioId: 'u1', organizacaoId: 'org-1' })).toEqual({
        marcadas: 3,
      });

      const pagina = await new ListarNotificacoesCasoDeUso(repositorio).executar({
        usuarioId: 'u1',
        organizacaoId: 'org-1',
        pagina: 1,
        tamanho: 20,
        apenasNaoLidas: true,
      });
      expect(pagina).toMatchObject({ itens: [], total: 0, totalNaoLidas: 0 });

      const daOutra = await new ListarNotificacoesCasoDeUso(repositorio).executar({
        usuarioId: 'u1',
        organizacaoId: 'org-2',
        pagina: 1,
        tamanho: 20,
        apenasNaoLidas: true,
      });
      expect(daOutra.total).toBe(1);
    });
  });

  describe('LimparNotificacoesAntigas', () => {
    it('apaga em lotes só as mais antigas que a retenção (RF27)', async () => {
      const total = LOTE_LIMPEZA + 5;
      const ids = Array.from({ length: total }, (_, i) => `u${i}`);
      destinatarios.membrosAtivosPorOrganizacao.set('org-1', new Set([...ids, 'novo']));
      await criar.executar(entrada({ destinatarios: { usuarioIds: ids } }));
      relogio.avancar(OPCOES.retencaoDias * 86_400 + 1);
      await criar.executar(entrada({ destinatarios: { usuarioIds: ['novo'] } }));

      const limpar = new LimparNotificacoesAntigasCasoDeUso(repositorio, relogio, OPCOES);
      expect(await limpar.executar()).toEqual({ apagadas: total });
      expect(repositorio.lotesApagados).toEqual([LOTE_LIMPEZA, 5]);
      expect([...repositorio.itens.values()].map((n) => n.usuarioId)).toEqual(['novo']);
    });
  });
});
