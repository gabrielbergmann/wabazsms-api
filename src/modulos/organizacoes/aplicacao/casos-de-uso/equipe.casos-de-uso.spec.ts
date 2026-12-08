import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  criarKitOrganizacoes,
  type FalsosOrganizacoes,
  type KitOrganizacoes,
  semearMembro,
  semearOrganizacao,
} from '../../../../../test/falsos/organizacoes';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import type { Membro } from '../../dominio/membro.entidade';
import type { Organizacao } from '../../dominio/organizacao.entidade';
import { AceitarConviteNoCadastroCasoDeUso } from './aceitar-convite-no-cadastro.caso-de-uso';
import { AceitarConviteCasoDeUso } from './aceitar-convite.caso-de-uso';
import { AlterarPerfilMembroCasoDeUso } from './alterar-perfil-membro.caso-de-uso';
import type { AtorOrganizacao } from './ator-organizacao';
import { AvaliarPermissaoCasoDeUso } from './avaliar-permissao.caso-de-uso';
import { CancelarConviteCasoDeUso } from './cancelar-convite.caso-de-uso';
import { ConsultarConviteCasoDeUso } from './consultar-convite.caso-de-uso';
import { ConsultarMembroCasoDeUso } from './consultar-membro.caso-de-uso';
import { ConsultarSituacaoOrganizacaoCasoDeUso } from './consultar-situacao-organizacao.caso-de-uso';
import { CriarConviteCasoDeUso } from './criar-convite.caso-de-uso';
import { DesativarMembroCasoDeUso } from './desativar-membro.caso-de-uso';
import { EditarOrganizacaoCasoDeUso } from './editar-organizacao.caso-de-uso';
import { ListarConvitesCasoDeUso } from './listar-convites.caso-de-uso';
import { ListarMembrosCasoDeUso } from './listar-membros.caso-de-uso';
import { ListarUsuariosComPermissaoCasoDeUso } from './listar-usuarios-com-permissao.caso-de-uso';
import { ObterAcessoDoUsuarioCasoDeUso } from './obter-acesso-do-usuario.caso-de-uso';
import { ObterOrganizacaoCasoDeUso } from './obter-organizacao.caso-de-uso';
import { ReativarMembroCasoDeUso } from './reativar-membro.caso-de-uso';
import { ReenviarConviteCasoDeUso } from './reenviar-convite.caso-de-uso';
import { RegistrarAcessoOrganizacaoCasoDeUso } from './registrar-acesso-organizacao.caso-de-uso';
import { RemoverMembroCasoDeUso } from './remover-membro.caso-de-uso';
import { ValidarConviteParaCadastroCasoDeUso } from './validar-convite-para-cadastro.caso-de-uso';

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

const COM_2FA = { doisFatoresAtivo: true, segundoFatorVerificado: true };
const SEM_2FA = { doisFatoresAtivo: false, segundoFatorVerificado: false };

describe('casos de uso de organizações e equipe (spec 003)', () => {
  let kit: KitOrganizacoes;
  let falsos: FalsosOrganizacoes;
  let organizacao: Organizacao;
  let admin: Membro;
  let ator: AtorOrganizacao;

  beforeEach(async () => {
    kit = await criarKitOrganizacoes();
    falsos = kit.falsos;
    organizacao = await semearOrganizacao(falsos);
    admin = await semearMembro(falsos, organizacao.id, { usuarioId: 'u-admin', perfil: 'ADMIN' });
    ator = { usuarioId: 'u-admin', organizacaoId: organizacao.id, ip: '203.0.113.1' };
  });

  describe('permissões', () => {
    const avaliar = (entrada: Partial<Parameters<AvaliarPermissaoCasoDeUso['executar']>[0]>) =>
      kit.modulo.get(AvaliarPermissaoCasoDeUso).executar({
        permissoes: ['organizacao:ler'],
        usuarioId: 'u-admin',
        organizacaoId: organizacao.id,
        perfilPlataforma: null,
        ...SEM_2FA,
        ...entrada,
      });

    it('decide pela organização ativa, membro, bloqueio, perfil e 2FA (RF02 a RF05)', async () => {
      expect(await avaliar({})).toEqual({ perfilOrganizacao: 'ADMIN' });
      expect(await codigoDoErro(avaliar({ organizacaoId: null }))).toBe(
        'ACESSO_SEM_ORGANIZACAO_ATIVA',
      );
      expect(await codigoDoErro(avaliar({ usuarioId: 'estranho' }))).toBe('ACESSO_NEGADO');
      expect(await codigoDoErro(avaliar({ permissoes: ['equipe:gerenciar'] }))).toBe(
        'ACESSO_SEGUNDO_FATOR_OBRIGATORIO',
      );
      expect(
        await avaliar({ permissoes: ['equipe:gerenciar', 'pedidos:criar'], ...COM_2FA }),
      ).toEqual({ perfilOrganizacao: 'ADMIN' });
      const financeiro = await semearMembro(falsos, organizacao.id, { perfil: 'FINANCEIRO' });
      expect(
        await codigoDoErro(
          avaliar({ usuarioId: financeiro.usuarioId, permissoes: ['pedidos:criar'] }),
        ),
      ).toBe('ACESSO_NEGADO');
      const desativado = await semearMembro(falsos, organizacao.id, { status: 'DESATIVADO' });
      expect(await codigoDoErro(avaliar({ usuarioId: desativado.usuarioId }))).toBe(
        'ACESSO_NEGADO',
      );
      const bloqueada = await semearOrganizacao(falsos, { status: 'BLOQUEADA' });
      await semearMembro(falsos, bloqueada.id, { usuarioId: 'u-admin', perfil: 'ADMIN' });
      expect(await codigoDoErro(avaliar({ organizacaoId: bloqueada.id }))).toBe(
        'ORGANIZACAO_BLOQUEADA',
      );
    });

    it('permissão da plataforma usa o perfil da plataforma e não pede organização (RF04)', async () => {
      const plataforma = { permissoes: ['plataforma:ler'] as const, organizacaoId: null };
      expect(await avaliar({ ...plataforma, perfilPlataforma: 'SUPORTE', ...COM_2FA })).toEqual({
        perfilOrganizacao: null,
      });
      expect(await codigoDoErro(avaliar({ ...plataforma, perfilPlataforma: 'SUPORTE' }))).toBe(
        'ACESSO_SEGUNDO_FATOR_OBRIGATORIO',
      );
      expect(await codigoDoErro(avaliar({ ...plataforma, ...COM_2FA }))).toBe(
        'PLATAFORMA_ACESSO_NEGADO',
      );
      // Spec 010, RF03: Suporte com 2FA numa permissão de escrita da plataforma.
      expect(
        await codigoDoErro(
          avaliar({
            permissoes: ['plataforma:configurar'],
            organizacaoId: null,
            perfilPlataforma: 'SUPORTE',
            ...COM_2FA,
          }),
        ),
      ).toBe('PLATAFORMA_SOMENTE_LEITURA');
      expect(
        await avaliar({
          permissoes: ['plataforma:configurar'],
          organizacaoId: null,
          perfilPlataforma: 'SUPER_ADMIN',
          ...COM_2FA,
        }),
      ).toEqual({ perfilOrganizacao: null });
    });

    it('calcula o acesso da sessão: vazio com organização bloqueada ou sem membro (RF06)', async () => {
      const obter = kit.modulo.get(ObterAcessoDoUsuarioCasoDeUso);
      const base = { usuarioId: 'u-admin', perfilPlataforma: null, ...SEM_2FA };
      expect(await obter.executar({ ...base, organizacaoId: organizacao.id })).toMatchObject({
        exigeSegundoFator: true,
        permissoesPlataforma: [],
      });
      const bloqueada = await semearOrganizacao(falsos, { status: 'BLOQUEADA' });
      await semearMembro(falsos, bloqueada.id, { usuarioId: 'u-admin', perfil: 'ADMIN' });
      expect(await obter.executar({ ...base, organizacaoId: bloqueada.id })).toEqual({
        permissoes: [],
        exigeSegundoFator: false,
        permissoesPlataforma: [],
      });
      expect(
        await obter.executar({
          ...base,
          organizacaoId: null,
          perfilPlataforma: 'SUPER_ADMIN',
          ...COM_2FA,
        }),
      ).toEqual({
        permissoes: [],
        exigeSegundoFator: false,
        permissoesPlataforma: [
          'plataforma:ler',
          'plataforma:configurar',
          'plataforma:financeiro',
          'plataforma:moderar',
        ],
      });
    });

    it('consultas exportadas: situação, membro, usuários com permissão e último acesso', async () => {
      const operador = await semearMembro(falsos, organizacao.id, { perfil: 'OPERADOR' });
      await semearMembro(falsos, organizacao.id, { perfil: 'FINANCEIRO' });
      await semearMembro(falsos, organizacao.id, { perfil: 'OPERADOR', status: 'DESATIVADO' });
      expect(
        await kit.modulo.get(ConsultarSituacaoOrganizacaoCasoDeUso).executar(organizacao.id),
      ).toEqual({ status: 'ATIVA' });
      expect(
        await codigoDoErro(kit.modulo.get(ConsultarSituacaoOrganizacaoCasoDeUso).executar('x')),
      ).toBe('ORGANIZACAO_NAO_ENCONTRADA');
      const consultar = kit.modulo.get(ConsultarMembroCasoDeUso);
      expect(
        await consultar.executar({ organizacaoId: organizacao.id, usuarioId: operador.usuarioId }),
      ).toEqual({ perfil: 'OPERADOR', status: 'ATIVO' });
      expect(
        await consultar.executar({ organizacaoId: organizacao.id, usuarioId: 'x' }),
      ).toBeNull();
      expect(
        await kit.modulo
          .get(ListarUsuariosComPermissaoCasoDeUso)
          .executar({ organizacaoId: organizacao.id, permissao: 'pedidos:criar' }),
      ).toEqual(['u-admin', operador.usuarioId]);

      const registrar = kit.modulo.get(RegistrarAcessoOrganizacaoCasoDeUso);
      await registrar.executar({ usuarioId: operador.usuarioId, organizacaoId: organizacao.id });
      expect(falsos.membros.itens.get(operador.id)?.paraProps().ultimoAcessoEm).toEqual(
        falsos.relogio.agora(),
      );
      expect(
        await codigoDoErro(registrar.executar({ usuarioId: 'x', organizacaoId: organizacao.id })),
      ).toBe('ORGANIZACAO_NAO_ENCONTRADA');
    });
  });

  describe('dados da organização', () => {
    it('edita só os campos enviados, audita os nomes e publica organizacao.atualizada (RF08)', async () => {
      const editar = kit.modulo.get(EditarOrganizacaoCasoDeUso);
      const editada = await editar.executar({ ator, edicao: { telefone: '+5511988887777' } });
      expect(editada).toMatchObject({ telefone: '+5511988887777', nome: 'Loja Exemplo' });
      expect(falsos.auditoria.registros.at(-1)).toMatchObject({
        acao: 'organizacao.editada',
        dados: { campos: ['telefone'] },
        organizacaoId: organizacao.id,
        ip: '203.0.113.1',
      });
      expect(falsos.hub.publicados).toEqual([
        {
          organizacaoId: organizacao.id,
          evento: { tipo: 'organizacao.atualizada', dados: { id: organizacao.id } },
        },
      ]);
      await editar.executar({ ator, edicao: { telefone: '+5511988887777' } });
      expect(falsos.auditoria.acoes()).toEqual(['organizacao.editada']);

      expect(
        (
          await kit.modulo
            .get(ObterOrganizacaoCasoDeUso)
            .executar({ organizacaoId: organizacao.id })
        ).telefone,
      ).toBe('+5511988887777');
      expect(
        await codigoDoErro(
          kit.modulo.get(ObterOrganizacaoCasoDeUso).executar({ organizacaoId: 'x' }),
        ),
      ).toBe('ORGANIZACAO_NAO_ENCONTRADA');
      expect(
        await codigoDoErro(
          editar.executar({ ator: { ...ator, organizacaoId: 'x' }, edicao: { nome: 'X' } }),
        ),
      ).toBe('ORGANIZACAO_NAO_ENCONTRADA');
    });
  });

  describe('membros', () => {
    it('lista paginado com nome, e-mail e "voce" (RF09)', async () => {
      await semearMembro(falsos, organizacao.id, { perfil: 'OPERADOR' });
      await semearMembro(falsos, organizacao.id, { perfil: 'FINANCEIRO' });
      const listar = kit.modulo.get(ListarMembrosCasoDeUso);
      const pagina = await listar.executar({
        organizacaoId: organizacao.id,
        usuarioIdAtual: 'u-admin',
        pagina: 1,
        tamanho: 2,
      });
      expect(pagina.total).toBe(3);
      expect(pagina.itens).toHaveLength(2);
      expect(pagina.itens[0]).toMatchObject({
        id: admin.id,
        nome: 'Pessoa u-admin',
        email: 'u-admin@exemplo.com.br',
        voce: true,
      });
      const filtrada = await listar.executar({
        organizacaoId: organizacao.id,
        usuarioIdAtual: 'u-admin',
        pagina: 1,
        tamanho: 20,
        perfil: 'FINANCEIRO',
        status: 'ATIVO',
      });
      expect(filtrada.itens.map((membro) => membro.perfil)).toEqual(['FINANCEIRO']);
    });

    it('altera perfil com auditoria e publica; recusa rebaixar o último Admin (RF10, RF14)', async () => {
      const operador = await semearMembro(falsos, organizacao.id, { perfil: 'OPERADOR' });
      const alterar = kit.modulo.get(AlterarPerfilMembroCasoDeUso);
      const visao = await alterar.executar({ ator, membroId: operador.id, perfil: 'FINANCEIRO' });
      expect(visao).toMatchObject({ perfil: 'FINANCEIRO', voce: false });
      expect(falsos.auditoria.registros.at(-1)).toMatchObject({
        acao: 'membro.perfil_alterado',
        recursoId: operador.id,
        dados: { perfilAnterior: 'OPERADOR', perfilNovo: 'FINANCEIRO' },
      });
      expect(falsos.hub.tipos()).toEqual(['organizacao.atualizada']);
      expect(falsos.organizacoes.bloqueios).toBe(1);

      expect(
        await codigoDoErro(alterar.executar({ ator, membroId: admin.id, perfil: 'OPERADOR' })),
      ).toBe('ORGANIZACAO_SEM_ADMIN_ATIVO');
      expect(
        await codigoDoErro(alterar.executar({ ator, membroId: 'x', perfil: 'OPERADOR' })),
      ).toBe('ORGANIZACAO_MEMBRO_NAO_ENCONTRADO');
      expect(
        await codigoDoErro(
          alterar.executar({
            ator: { ...ator, organizacaoId: 'x' },
            membroId: admin.id,
            perfil: 'OPERADOR',
          }),
        ),
      ).toBe('ORGANIZACAO_NAO_ENCONTRADA');
    });

    it('Admin com usuário bloqueado não conta como Admin ativo (RF14)', async () => {
      await semearMembro(falsos, organizacao.id, { perfil: 'ADMIN', usuarioBloqueado: true });
      expect(
        await codigoDoErro(
          kit.modulo.get(DesativarMembroCasoDeUso).executar({ ator, membroId: admin.id }),
        ),
      ).toBe('ORGANIZACAO_SEM_ADMIN_ATIVO');
    });

    it('desativa e remove encerrando as sessões depois do commit; reativa (RF11 a RF13)', async () => {
      const outroAdmin = await semearMembro(falsos, organizacao.id, { perfil: 'ADMIN' });
      const operador = await semearMembro(falsos, organizacao.id, { perfil: 'OPERADOR' });

      const desativado = await kit.modulo
        .get(DesativarMembroCasoDeUso)
        .executar({ ator, membroId: operador.id });
      expect(desativado.status).toBe('DESATIVADO');
      expect(falsos.sessoes.encerradas).toEqual([operador.usuarioId]);
      expect(falsos.auditoria.registros.at(-1)).toMatchObject({
        acao: 'membro.desativado',
        dados: { usuarioId: operador.usuarioId, perfil: 'OPERADOR' },
      });

      const reativado = await kit.modulo
        .get(ReativarMembroCasoDeUso)
        .executar({ ator, membroId: operador.id });
      expect(reativado.status).toBe('ATIVO');
      expect(falsos.sessoes.encerradas).toHaveLength(1);

      // O Admin remove a si mesmo: permitido porque há outro Admin ativo.
      await kit.modulo.get(RemoverMembroCasoDeUso).executar({ ator, membroId: admin.id });
      expect(falsos.membros.itens.has(admin.id)).toBe(false);
      expect(falsos.sessoes.encerradas).toEqual([operador.usuarioId, 'u-admin']);
      expect(falsos.auditoria.registros.at(-1)).toMatchObject({
        acao: 'membro.removido',
        dados: { perfil: 'ADMIN' },
      });
      expect(
        await codigoDoErro(
          kit.modulo.get(RemoverMembroCasoDeUso).executar({
            ator: { ...ator, usuarioId: outroAdmin.usuarioId },
            membroId: outroAdmin.id,
          }),
        ),
      ).toBe('ORGANIZACAO_SEM_ADMIN_ATIVO');
    });
  });

  describe('convites', () => {
    const criar = (email = 'novo@exemplo.com.br') =>
      kit.modulo.get(CriarConviteCasoDeUso).executar({ ator, email, perfil: 'OPERADOR' });

    it('cria pendente, guarda só o hash, envia o e-mail e audita (RF16)', async () => {
      const visao = await criar(' Novo@Exemplo.com.br ');
      expect(visao).toMatchObject({
        email: 'novo@exemplo.com.br',
        perfil: 'OPERADOR',
        situacao: 'PENDENTE',
        envios: 1,
        convidadoPor: { usuarioId: 'u-admin', nome: 'Pessoa u-admin' },
      });
      const token = falsos.emails.ultimoToken();
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(JSON.stringify([...falsos.convites.itens.values()][0]?.paraProps())).not.toContain(
        token,
      );
      expect(falsos.emails.enviados[0]).toMatchObject({
        para: 'novo@exemplo.com.br',
        organizacao: 'Loja Exemplo',
        convidadoPor: 'Pessoa u-admin',
        envios: 1,
      });
      expect(falsos.emails.enviados[0]?.link).toMatch(
        /^http:\/\/localhost:5180\/convites\/aceitar\?token=/,
      );
      expect(falsos.auditoria.registros.at(-1)).toMatchObject({
        acao: 'convite.criado',
        dados: { email: 'novo@exemplo.com.br', perfil: 'OPERADOR' },
      });
    });

    it('recusa membro existente, pendente vigente e o limite; cancela o pendente vencido (RF17)', async () => {
      await semearMembro(falsos, organizacao.id, {
        perfil: 'OPERADOR',
        status: 'DESATIVADO',
        email: 'membro@exemplo.com.br',
      });
      expect(await codigoDoErro(criar('membro@exemplo.com.br'))).toBe(
        'ORGANIZACAO_CONVITE_JA_MEMBRO',
      );
      await criar();
      expect(await codigoDoErro(criar())).toBe('ORGANIZACAO_CONVITE_PENDENTE_EXISTENTE');

      falsos.relogio.avancar(604800);
      const novo = await criar();
      expect(novo.situacao).toBe('PENDENTE');
      const situacoes = [...falsos.convites.itens.values()].map((convite) =>
        convite.situacao(falsos.relogio.agora()),
      );
      expect(situacoes).toEqual(['CANCELADO', 'PENDENTE']);

      const limitado = await criarKitOrganizacoes({
        appUrl: 'http://localhost:5180',
        conviteValidadeSegundos: 604800,
        conviteReenvioIntervaloSegundos: 60,
        convitesPendentesMaximo: 1,
      });
      const org = await semearOrganizacao(limitado.falsos);
      await semearMembro(limitado.falsos, org.id, { usuarioId: 'u-admin', perfil: 'ADMIN' });
      const criarLimitado = (email: string) =>
        limitado.modulo
          .get(CriarConviteCasoDeUso)
          .executar({ ator: { ...ator, organizacaoId: org.id }, email, perfil: 'FINANCEIRO' });
      await criarLimitado('a@exemplo.com.br');
      expect(await codigoDoErro(criarLimitado('b@exemplo.com.br'))).toBe(
        'ORGANIZACAO_LIMITE_CONVITES',
      );
      expect(
        await codigoDoErro(
          kit.modulo
            .get(CriarConviteCasoDeUso)
            .executar({ ator: { ...ator, organizacaoId: 'x' }, email: 'c@x.com', perfil: 'ADMIN' }),
        ),
      ).toBe('ORGANIZACAO_NAO_ENCONTRADA');
    });

    it('reenvia com token novo (o anterior para de valer) e respeita 60 s (RF18)', async () => {
      const visao = await criar();
      const antigo = falsos.emails.ultimoToken();
      const reenviar = kit.modulo.get(ReenviarConviteCasoDeUso);
      expect(await codigoDoErro(reenviar.executar({ ator, conviteId: visao.id }))).toBe(
        'ORGANIZACAO_CONVITE_REENVIO_MUITO_CEDO',
      );
      falsos.relogio.avancar(60);
      const reenviado = await reenviar.executar({ ator, conviteId: visao.id });
      expect(reenviado.envios).toBe(2);
      expect(falsos.emails.enviados.at(-1)?.envios).toBe(2);
      const novo = falsos.emails.ultimoToken();
      expect(novo).not.toBe(antigo);
      const consultar = kit.modulo.get(ConsultarConviteCasoDeUso);
      expect(await codigoDoErro(consultar.executar({ token: antigo }))).toBe(
        'ORGANIZACAO_CONVITE_INVALIDO',
      );
      expect(await consultar.executar({ token: novo })).toMatchObject({
        organizacaoNome: 'Loja Exemplo',
        perfil: 'OPERADOR',
        email: 'novo@exemplo.com.br',
        contaExistente: false,
      });
      expect(falsos.auditoria.acoes()).toEqual(['convite.criado', 'convite.reenviado']);
      expect(await codigoDoErro(reenviar.executar({ ator, conviteId: 'x' }))).toBe(
        'ORGANIZACAO_CONVITE_NAO_ENCONTRADO',
      );
    });

    it('cancela só pendente e lista com a situação calculada (RF19, RF20)', async () => {
      const primeiro = await criar('a@exemplo.com.br');
      await criar('b@exemplo.com.br');
      const cancelar = kit.modulo.get(CancelarConviteCasoDeUso);
      expect((await cancelar.executar({ ator, conviteId: primeiro.id })).situacao).toBe(
        'CANCELADO',
      );
      expect(await codigoDoErro(cancelar.executar({ ator, conviteId: primeiro.id }))).toBe(
        'ORGANIZACAO_CONVITE_NAO_PENDENTE',
      );
      expect(await codigoDoErro(cancelar.executar({ ator, conviteId: 'x' }))).toBe(
        'ORGANIZACAO_CONVITE_NAO_ENCONTRADO',
      );
      const listar = kit.modulo.get(ListarConvitesCasoDeUso);
      const todos = await listar.executar({
        organizacaoId: organizacao.id,
        pagina: 1,
        tamanho: 20,
      });
      expect(todos.total).toBe(2);
      expect(todos.itens.map((convite) => convite.email)).toEqual([
        'b@exemplo.com.br',
        'a@exemplo.com.br',
      ]);
      falsos.relogio.avancar(604800);
      const expirados = await listar.executar({
        organizacaoId: organizacao.id,
        pagina: 1,
        tamanho: 20,
        situacao: 'EXPIRADO',
      });
      expect(expirados.itens.map((convite) => convite.email)).toEqual(['b@exemplo.com.br']);
    });

    it('aceita com a conta do mesmo e-mail e cria o membro (RF22)', async () => {
      await criar('ana@exemplo.com.br');
      const token = falsos.emails.ultimoToken();
      falsos.usuarios.adicionar({ id: 'u-ana', email: 'ana@exemplo.com.br' });
      falsos.usuarios.adicionar({ id: 'u-bia', email: 'bia@exemplo.com.br' });
      const aceitar = kit.modulo.get(AceitarConviteCasoDeUso);

      expect(await codigoDoErro(aceitar.executar({ token, usuarioId: 'u-bia' }))).toBe(
        'ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE',
      );
      expect(await codigoDoErro(aceitar.executar({ token, usuarioId: 'nao-existe' }))).toBe(
        'ORGANIZACAO_CONVITE_INVALIDO',
      );
      expect(await aceitar.executar({ token, usuarioId: 'u-ana', rastreio: 'r1' })).toEqual({
        organizacaoId: organizacao.id,
      });
      expect(
        await kit.modulo
          .get(ConsultarMembroCasoDeUso)
          .executar({ organizacaoId: organizacao.id, usuarioId: 'u-ana' }),
      ).toEqual({ perfil: 'OPERADOR', status: 'ATIVO' });
      expect(falsos.auditoria.registros.at(-1)).toMatchObject({
        acao: 'convite.aceito',
        atorId: 'u-ana',
        rastreio: 'r1',
      });
      expect(await codigoDoErro(aceitar.executar({ token, usuarioId: 'u-ana' }))).toBe(
        'ORGANIZACAO_CONVITE_INVALIDO',
      );
      expect(
        await codigoDoErro(kit.modulo.get(ConsultarConviteCasoDeUso).executar({ token: 'x' })),
      ).toBe('ORGANIZACAO_CONVITE_INVALIDO');
    });

    it('recusa aceitar quem já é membro (RF17) e valida para o cadastro (RF23)', async () => {
      await semearMembro(falsos, organizacao.id, {
        usuarioId: 'u-ana',
        email: 'ana@exemplo.com.br',
      });
      // Convite direto no repositório: a criação recusaria o e-mail de membro.
      await criar('outra@exemplo.com.br');
      const token = falsos.emails.ultimoToken();
      const noCadastro = kit.modulo.get(AceitarConviteNoCadastroCasoDeUso);
      expect(
        await codigoDoErro(
          noCadastro.executar({ token, usuarioId: 'u-ana', email: 'outra@exemplo.com.br' }),
        ),
      ).toBe('ORGANIZACAO_CONVITE_JA_MEMBRO');

      const validar = kit.modulo.get(ValidarConviteParaCadastroCasoDeUso);
      expect(await validar.executar({ token, email: 'OUTRA@exemplo.com.br' })).toEqual({
        organizacaoId: organizacao.id,
      });
      expect(
        await codigoDoErro(validar.executar({ token, email: 'diferente@exemplo.com.br' })),
      ).toBe('ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE');
      expect(
        await noCadastro.executar({
          token,
          usuarioId: 'u-nova',
          email: 'outra@exemplo.com.br',
          ip: '203.0.113.9',
        }),
      ).toEqual({ organizacaoId: organizacao.id });
    });
  });
});
