import { beforeEach, describe, expect, it } from '@jest/globals';
import { PinoLogger } from 'nestjs-pino';
import {
  criarKitIdentidade,
  type KitIdentidade,
  RelogioFalso,
  semearUsuario,
} from '../../../../../test/falsos/identidade';
import { NotificacoesMemoria } from '../../../../../test/falsos/notificacoes';
import {
  criarKitOrganizacoes,
  type KitOrganizacoes,
  semearMembro,
  semearOrganizacao,
} from '../../../../../test/falsos/organizacoes';
import { BuscarUsuariosPorIdsCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import { CriarSessaoCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/criar-sessao.caso-de-uso';
import { ListarUsuariosPorPerfilPlataformaCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/listar-usuarios-por-perfil-plataforma.caso-de-uso';
import { ValidarSessaoCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/validar-sessao.caso-de-uso';
import { ConsultarMembroCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/consultar-membro.caso-de-uso';
import { ListarUsuariosComPermissaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/listar-usuarios-com-permissao.caso-de-uso';
import { LimparNotificacoesAntigasCasoDeUso } from '../../aplicacao/casos-de-uso/limpar-notificacoes-antigas.caso-de-uso';
import {
  AgendadorManutencaoNotificacoes,
  ManutencaoNotificacoesProcessador,
  TAREFA_LIMPAR_NOTIFICACOES,
} from '../filas/manutencao-notificacoes.processador';
import { DestinatariosAdaptador } from './destinatarios.adaptador';
import { ValidadorSessaoAdaptador } from './validador-sessao.adaptador';

const logger = new PinoLogger({ pinoHttp: { level: 'silent' } });

describe('adaptadores das notificações (spec 003)', () => {
  let identidade: KitIdentidade;
  let organizacoes: KitOrganizacoes;
  let organizacaoId: string;

  beforeEach(async () => {
    identidade = await criarKitIdentidade();
    organizacoes = await criarKitOrganizacoes();
    organizacaoId = (await semearOrganizacao(organizacoes.falsos)).id;
  });

  it('DestinatariosAdaptador resolve por permissão, perfil, membros e usuários ativos', async () => {
    await semearMembro(organizacoes.falsos, organizacaoId, {
      usuarioId: 'u-admin',
      perfil: 'ADMIN',
    });
    await semearMembro(organizacoes.falsos, organizacaoId, {
      usuarioId: 'u-fin',
      perfil: 'FINANCEIRO',
    });
    await semearMembro(organizacoes.falsos, organizacaoId, {
      usuarioId: 'u-op',
      perfil: 'OPERADOR',
      status: 'DESATIVADO',
    });
    const ativo = semearUsuario(identidade.falsos, { email: 'ativo@exemplo.com.br' });
    const bloqueado = semearUsuario(identidade.falsos, {
      email: 'bloqueado@exemplo.com.br',
      bloqueado: true,
    });
    ativo.definirPerfilPlataforma('SUPER_ADMIN', identidade.falsos.relogio.agora());
    await identidade.falsos.usuarios.salvar(ativo);

    const adaptador = new DestinatariosAdaptador(
      organizacoes.modulo.get(ListarUsuariosComPermissaoCasoDeUso),
      organizacoes.modulo.get(ConsultarMembroCasoDeUso),
      identidade.modulo.get(ListarUsuariosPorPerfilPlataformaCasoDeUso),
      identidade.modulo.get(BuscarUsuariosPorIdsCasoDeUso),
    );

    expect((await adaptador.comPermissao(organizacaoId, 'carteira:ler-extrato')).sort()).toEqual([
      'u-admin',
      'u-fin',
    ]);
    expect(await adaptador.comPerfilPlataforma('SUPER_ADMIN')).toEqual([ativo.id]);
    expect(await adaptador.membrosAtivos(organizacaoId, ['u-admin', 'u-op', 'u-nada'])).toEqual([
      'u-admin',
    ]);
    expect(await adaptador.usuariosAtivos([ativo.id, bloqueado.id])).toEqual([ativo.id]);
  });

  describe('ValidadorSessaoAdaptador', () => {
    let usuarioId: string;
    let token: string;
    let adaptador: ValidadorSessaoAdaptador;

    beforeEach(async () => {
      usuarioId = semearUsuario(identidade.falsos).id;
      await semearMembro(organizacoes.falsos, organizacaoId, { usuarioId });
      ({ token } = await identidade.modulo.get(CriarSessaoCasoDeUso).executar({
        usuarioId,
        segundoFatorVerificado: false,
        organizacaoAtivaId: organizacaoId,
        ip: '203.0.113.10',
        agenteUsuario: 'jest',
      }));
      adaptador = new ValidadorSessaoAdaptador(
        identidade.modulo.get(ValidarSessaoCasoDeUso),
        organizacoes.modulo.get(ConsultarMembroCasoDeUso),
      );
    });

    it('sessão vigente, mesma organização e membro ativo: VALIDA', async () => {
      expect(await adaptador.situacao({ tokenSessao: token, usuarioId, organizacaoId })).toBe(
        'VALIDA',
      );
    });

    it('token inválido ou de outro usuário: SESSAO', async () => {
      expect(await adaptador.situacao({ tokenSessao: 'x', usuarioId, organizacaoId })).toBe(
        'SESSAO',
      );
      expect(
        await adaptador.situacao({ tokenSessao: token, usuarioId: 'outro', organizacaoId }),
      ).toBe('SESSAO');
    });

    it('outra organização ativa: ORGANIZACAO_TROCADA; membro desativado: MEMBRO', async () => {
      expect(
        await adaptador.situacao({ tokenSessao: token, usuarioId, organizacaoId: 'org-outra' }),
      ).toBe('ORGANIZACAO_TROCADA');

      const membro = await organizacoes.falsos.membros.buscarDoUsuario(organizacaoId, usuarioId);
      if (membro === null) throw new Error('sem membro');
      membro.desativar(organizacoes.falsos.relogio.agora());
      await organizacoes.falsos.membros.salvar(membro);
      expect(await adaptador.situacao({ tokenSessao: token, usuarioId, organizacaoId })).toBe(
        'MEMBRO',
      );
    });

    it('erro que não é de domínio sobe (o fluxo fecha sem motivo)', async () => {
      const quebrado = new ValidadorSessaoAdaptador(
        identidade.modulo.get(ValidarSessaoCasoDeUso),
        organizacoes.modulo.get(ConsultarMembroCasoDeUso),
      );
      identidade.falsos.sessoes.buscarPorHash = () => Promise.reject(new Error('redis fora'));
      await expect(
        quebrado.situacao({ tokenSessao: token, usuarioId, organizacaoId }),
      ).rejects.toThrow('redis fora');
    });
  });

  it('agenda a limpeza diária às 03:30 de Brasília e o processador roda só a tarefa certa', async () => {
    const agendados: unknown[][] = [];
    const agendador = new AgendadorManutencaoNotificacoes({
      upsertJobScheduler: (...argumentos) => {
        agendados.push(argumentos);
        return Promise.resolve();
      },
    });
    await agendador.onApplicationBootstrap();
    expect(agendados).toEqual([
      [
        TAREFA_LIMPAR_NOTIFICACOES,
        { pattern: '30 3 * * *', tz: 'America/Sao_Paulo' },
        { name: TAREFA_LIMPAR_NOTIFICACOES },
      ],
    ]);

    const repositorio = new NotificacoesMemoria();
    const processador = new ManutencaoNotificacoesProcessador(
      new LimparNotificacoesAntigasCasoDeUso(repositorio, new RelogioFalso(), {
        sseBatimentoSegundos: 25,
        retencaoDias: 90,
      }),
      logger,
    );
    expect(await processador.process({ name: TAREFA_LIMPAR_NOTIFICACOES, id: '1' })).toEqual({
      apagadas: 0,
    });
    expect(repositorio.lotesApagados).toEqual([0]);
    expect(await processador.process({ name: 'outra', id: '2' })).toEqual({ apagadas: 0 });
    expect(repositorio.lotesApagados).toEqual([0]);
  });
});
