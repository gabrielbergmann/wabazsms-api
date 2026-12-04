import { describe, expect, it } from '@jest/globals';
import {
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from '../../../../../test/falsos/identidade';
import { DestinatariosFalsos, NotificacoesMemoria } from '../../../../../test/falsos/notificacoes';
import { HubTempoRealFalso } from '../../../../../test/falsos/organizacoes';
import { CriarNotificacaoCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type { NotificacaoPlataforma } from '../../aplicacao/portas/notificador-plataforma.porta';
import { NotificadorNotificacoesAdaptador } from './notificador-notificacoes.adaptador';

const AVISO: NotificacaoPlataforma = {
  tipo: 'provedores.saldo_baixo',
  provedor: 'SMS24H',
  titulo: 'Saldo baixo no provedor SMS24H',
  mensagem: 'O saldo do provedor está abaixo do mínimo.',
  link: '/plataforma/provedores',
};

describe('NotificadorNotificacoesAdaptador (ADR-005.10)', () => {
  it('notifica os Super Admins sem organização, uma vez por dia e provedor', async () => {
    const repositorio = new NotificacoesMemoria();
    const destinatarios = new DestinatariosFalsos();
    destinatarios.porPerfil.set('SUPER_ADMIN', ['u-super-1', 'u-super-2']);
    const relogio = new RelogioFalso();
    const hub = new HubTempoRealFalso();
    const adaptador = new NotificadorNotificacoesAdaptador(
      new CriarNotificacaoCasoDeUso(
        repositorio,
        destinatarios,
        new TransacaoFalsa(),
        hub,
        new GeradorIdSequencial(),
        relogio,
      ),
      relogio,
    );

    await adaptador.notificarSuperAdmins(AVISO);
    await adaptador.notificarSuperAdmins(AVISO);
    expect(repositorio.itens.size).toBe(2);
    expect(repositorio.daUsuario('u-super-1')[0]?.paraProps()).toMatchObject({
      organizacaoId: null,
      tipo: 'provedores.saldo_baixo',
      link: '/plataforma/provedores',
      referenciaTipo: 'provedor',
      referenciaId: 'SMS24H',
      chaveDeduplicacao: 'provedores.saldo_baixo:provedor:SMS24H:2026-12-03',
    });

    await adaptador.notificarSuperAdmins({ ...AVISO, provedor: 'ONLINESIM' });
    relogio.avancar(86_400);
    await adaptador.notificarSuperAdmins(AVISO);
    expect(repositorio.itens.size).toBe(6);
    expect(hub.publicados).toHaveLength(0);
  });
});
