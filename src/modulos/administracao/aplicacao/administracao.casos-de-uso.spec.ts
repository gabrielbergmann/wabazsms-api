import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ATOR,
  criarKitAdministracao,
  type FalsosAdministracao,
  type KitAdministracao,
  LANDING_1,
  landingExemplo,
  lancamentoExemplo,
  MOTIVO,
  ORG_A,
  ORG_B,
  PEDIDO_1,
  PEDIDO_2,
  PROVEDOR_SMS24H,
  PROVEDOR_SVN,
  pedidoExemplo,
  semearOrganizacaoPlataforma,
  tentativaExemplo,
  USUARIO_CLIENTE,
  USUARIO_SA,
  usuarioExemplo,
} from '../../../../test/falsos/administracao';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { AjustarSaldoManualmenteCasoDeUso } from './casos-de-uso/ajustar-saldo-manualmente.caso-de-uso';
import { AlterarBloqueioOrganizacaoCasoDeUso } from './casos-de-uso/alterar-bloqueio-organizacao.caso-de-uso';
import { AlterarBloqueioUsuarioCasoDeUso } from './casos-de-uso/alterar-bloqueio-usuario.caso-de-uso';
import { AtualizarCotacaoPlataformaCasoDeUso } from './casos-de-uso/atualizar-cotacao-plataforma.caso-de-uso';
import { AtualizarProvedorPlataformaCasoDeUso } from './casos-de-uso/atualizar-provedor-plataforma.caso-de-uso';
import { DefinirPrecoLandingPlataformaCasoDeUso } from './casos-de-uso/definir-preco-landing-plataforma.caso-de-uso';
import { DefinirPrecoNivelPlataformaCasoDeUso } from './casos-de-uso/definir-preco-nivel-plataforma.caso-de-uso';
import { EstornarPedidoManualmenteCasoDeUso } from './casos-de-uso/estornar-pedido-manualmente.caso-de-uso';
import { GravarCredenciaisProvedorCasoDeUso } from './casos-de-uso/gravar-credenciais-provedor.caso-de-uso';
import { ListarAuditoriaPlataformaCasoDeUso } from './casos-de-uso/listar-auditoria-plataforma.caso-de-uso';
import { ListarLancamentosPlataformaCasoDeUso } from './casos-de-uso/listar-lancamentos-plataforma.caso-de-uso';
import { ListarLandingsPlataformaCasoDeUso } from './casos-de-uso/listar-landings-plataforma.caso-de-uso';
import { ListarOrganizacoesPlataformaCasoDeUso } from './casos-de-uso/listar-organizacoes-plataforma.caso-de-uso';
import { ListarPedidosPlataformaCasoDeUso } from './casos-de-uso/listar-pedidos-plataforma.caso-de-uso';
import { ListarPrecosLandingPlataformaCasoDeUso } from './casos-de-uso/listar-precos-landing-plataforma.caso-de-uso';
import { ListarPrecosNiveisPlataformaCasoDeUso } from './casos-de-uso/listar-precos-niveis-plataforma.caso-de-uso';
import { ListarProvedoresPlataformaCasoDeUso } from './casos-de-uso/listar-provedores-plataforma.caso-de-uso';
import { ListarRecargasPlataformaCasoDeUso } from './casos-de-uso/listar-recargas-plataforma.caso-de-uso';
import { ListarUsuariosPlataformaCasoDeUso } from './casos-de-uso/listar-usuarios-plataforma.caso-de-uso';
import { ObterCotacaoPlataformaCasoDeUso } from './casos-de-uso/obter-cotacao-plataforma.caso-de-uso';
import { ObterLandingPlataformaCasoDeUso } from './casos-de-uso/obter-landing-plataforma.caso-de-uso';
import { ObterOrganizacaoPlataformaCasoDeUso } from './casos-de-uso/obter-organizacao-plataforma.caso-de-uso';
import { ObterPainelIndicadoresCasoDeUso } from './casos-de-uso/obter-painel-indicadores.caso-de-uso';
import { ObterPedidoPlataformaCasoDeUso } from './casos-de-uso/obter-pedido-plataforma.caso-de-uso';
import { ObterProvedorPlataformaCasoDeUso } from './casos-de-uso/obter-provedor-plataforma.caso-de-uso';
import { ObterUsuarioPlataformaCasoDeUso } from './casos-de-uso/obter-usuario-plataforma.caso-de-uso';
import { RetirarLandingPlataformaCasoDeUso } from './casos-de-uso/retirar-landing-plataforma.caso-de-uso';
import { SolicitarSaldoProvedorCasoDeUso } from './casos-de-uso/solicitar-saldo-provedor.caso-de-uso';

const reais = (centavos: number): Dinheiro => Dinheiro.deCentavosNumero(centavos);

/** Código do erro de domínio; aceita lançamento síncrono (validação antes da transação). */
async function codigoDoErro(acao: () => Promise<unknown>): Promise<string> {
  try {
    await acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

/** Autor, IP e rastreio de toda auditoria `plataforma.*` (RF05). */
const AUTORIA = { atorTipo: 'USUARIO', atorId: USUARIO_SA, ip: '203.0.113.9', rastreio: 'r-1' };

describe('administração da plataforma: casos de uso (spec 010)', () => {
  let kit: KitAdministracao;
  let falsos: FalsosAdministracao;

  beforeEach(async () => {
    kit = await criarKitAdministracao();
    falsos = kit.falsos;
  });

  describe('provedores (RF06 a RF09)', () => {
    it('lista e obtém pelo código sem diferenciar caixa; fora do catálogo: 404', async () => {
      const lista = await kit.modulo.get(ListarProvedoresPlataformaCasoDeUso).executar();
      expect(lista.map((provedor) => provedor.codigo)).toEqual(['SMS24H', 'SVN']);
      const obter = kit.modulo.get(ObterProvedorPlataformaCasoDeUso);
      expect((await obter.executar({ codigo: ' sms24h ' })).id).toBe(PROVEDOR_SMS24H);
      expect(await codigoDoErro(() => obter.executar({ codigo: 'XPTO' }))).toBe(
        'PLATAFORMA_PROVEDOR_NAO_ENCONTRADO',
      );
    });

    it('muda prioridade e liga/desliga pela 005 e audita antes e depois', async () => {
      const atualizar = kit.modulo.get(AtualizarProvedorPlataformaCasoDeUso);

      const svn = await atualizar.executar({
        codigo: 'svn',
        ativo: true,
        prioridade: 5,
        ator: ATOR,
      });
      expect(svn).toMatchObject({ id: PROVEDOR_SVN, ativo: true, prioridade: 5 });
      const sms = await atualizar.executar({ codigo: 'SMS24H', ativo: false, ator: ATOR });
      expect(sms.ativo).toBe(false);
      await atualizar.executar({ codigo: 'SMS24H', ativo: false, prioridade: 10, ator: ATOR });

      expect(falsos.provedores.chamadas).toEqual([
        'prioridade:SVN:5',
        'ativar:SVN',
        'desativar:SMS24H',
      ]);
      expect(falsos.auditoria.registros[0]).toEqual({
        acao: 'plataforma.provedor_atualizado',
        ...AUTORIA,
        recursoTipo: 'provedor',
        recursoId: 'SVN',
        dados: { antes: { ativo: false, prioridade: 20 }, depois: { ativo: true, prioridade: 5 } },
      });
      expect(falsos.auditoria.registros[2]?.dados).toEqual({
        antes: { ativo: false, prioridade: 10 },
        depois: { ativo: false, prioridade: 10 },
      });
      expect(
        await codigoDoErro(() => atualizar.executar({ codigo: 'XPTO', ativo: true, ator: ATOR })),
      ).toBe('PLATAFORMA_PROVEDOR_NAO_ENCONTRADO');
    });

    it('só a prioridade, por ator sem IP nem rastreio: audita sem esses campos', async () => {
      await kit.modulo
        .get(AtualizarProvedorPlataformaCasoDeUso)
        .executar({ codigo: 'SVN', prioridade: 7, ator: { usuarioId: USUARIO_SA } });
      expect(falsos.provedores.chamadas).toEqual(['prioridade:SVN:7']);
      expect(falsos.auditoria.registros[0]).toEqual({
        acao: 'plataforma.provedor_atualizado',
        atorTipo: 'USUARIO',
        atorId: USUARIO_SA,
        recursoTipo: 'provedor',
        recursoId: 'SVN',
        dados: { antes: { ativo: false, prioridade: 20 }, depois: { ativo: false, prioridade: 7 } },
      });
    });

    it('grava credenciais e audita só os nomes dos campos', async () => {
      const gravar = kit.modulo.get(GravarCredenciaisProvedorCasoDeUso);
      const gravadas = await gravar.executar({
        codigo: 'sms24h',
        credenciais: { segredoWebhook: 'segredo-webhook', credencial: 'chave-secreta' },
        ator: ATOR,
      });
      expect(gravadas).toEqual({
        credenciaisConfiguradas: true,
        credenciaisAtualizadasEm: falsos.relogio.agora(),
      });
      expect(falsos.provedores.chamadas).toEqual(['credenciais:SMS24H:segredoWebhook,credencial']);
      const registro = falsos.auditoria.registros[0];
      expect(registro).toMatchObject({
        acao: 'plataforma.credenciais_provedor_atualizadas',
        recursoId: 'SMS24H',
        dados: { campos: ['credencial', 'segredoWebhook'] },
      });
      expect(JSON.stringify(registro)).not.toContain('chave-secreta');
    });

    it('pede o saldo ao provedor e audita a solicitação', async () => {
      const solicitado = await kit.modulo
        .get(SolicitarSaldoProvedorCasoDeUso)
        .executar({ codigo: 'SMS24H', ator: ATOR });
      expect(solicitado.solicitadoEm).toEqual(falsos.relogio.agora());
      expect(falsos.provedores.chamadas).toEqual(['saldo:SMS24H']);
      expect(falsos.auditoria.registros[0]).toMatchObject({
        acao: 'plataforma.saldo_provedor_solicitado',
        recursoId: 'SMS24H',
        dados: { solicitadoEm: falsos.relogio.agora().toISOString() },
      });
    });
  });

  describe('preços e cotação (RF10 a RF14)', () => {
    it('define e remove o preço do nível, auditando antes e depois', async () => {
      const definir = kit.modulo.get(DefinirPrecoNivelPlataformaCasoDeUso);
      const gold = await definir.executar({ nivel: 'GOLD', precoCentavos: 1500, ator: ATOR });
      expect(gold).toMatchObject({
        nivel: 'GOLD',
        preco: reais(1500),
        atualizadoPorUsuarioId: USUARIO_SA,
      });
      await definir.executar({ nivel: 'BRONZE', precoCentavos: null, ator: ATOR });
      await definir.executar({ nivel: 'SILVER', precoCentavos: 800, ator: ATOR });

      expect(falsos.auditoria.registros.map((r) => [r.acao, r.recursoId, r.dados])).toEqual([
        [
          'plataforma.preco_nivel_definido',
          'GOLD',
          { antesCentavos: '1000', depoisCentavos: '1500' },
        ],
        [
          'plataforma.preco_nivel_removido',
          'BRONZE',
          { antesCentavos: '500', depoisCentavos: null },
        ],
        [
          'plataforma.preco_nivel_definido',
          'SILVER',
          { antesCentavos: null, depoisCentavos: '800' },
        ],
      ]);
      const precos = await kit.modulo.get(ListarPrecosNiveisPlataformaCasoDeUso).executar();
      expect(precos.map((p) => [p.nivel, p.preco?.centavos ?? null])).toEqual([
        ['BRONZE', null],
        ['SILVER', 800n],
        ['GOLD', 1500n],
      ]);
      for (const precoCentavos of [0, 100_001]) {
        expect(
          await codigoDoErro(() => definir.executar({ nivel: 'GOLD', precoCentavos, ator: ATOR })),
        ).toBe('PLATAFORMA_PRECO_INVALIDO');
      }
    });

    it('define o preço do prazo da landing e audita', async () => {
      const definir = kit.modulo.get(DefinirPrecoLandingPlataformaCasoDeUso);
      await definir.executar({ prazoHoras: 24, precoCentavos: 2000, ator: ATOR });
      await definir.executar({ prazoHoras: 48, precoCentavos: 2500, ator: ATOR });
      expect(falsos.auditoria.registros.map((r) => r.dados)).toEqual([
        { antesCentavos: '1500', depoisCentavos: '2000' },
        { antesCentavos: null, depoisCentavos: '2500' },
      ]);
      const precos = await kit.modulo.get(ListarPrecosLandingPlataformaCasoDeUso).executar();
      expect(precos.map((p) => [p.prazoHoras, p.preco.centavos])).toEqual([
        [24, 2000n],
        [48, 2500n],
      ]);
      expect(
        await codigoDoErro(() =>
          definir.executar({ prazoHoras: 72, precoCentavos: 99, ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_PRECO_INVALIDO');
    });

    it('registra a cotação pela 005, audita e devolve a vigente', async () => {
      const atualizar = kit.modulo.get(AtualizarCotacaoPlataformaCasoDeUso);
      const cotacao = await atualizar.executar({
        valor: '5.4321',
        referenciaEm: '2026-12-03',
        ator: ATOR,
      });
      expect(cotacao).toEqual({
        valor: '5.432100',
        referenciaEm: '2026-12-03',
        origem: 'REGISTRADA',
        desatualizada: false,
      });
      expect(await kit.modulo.get(ObterCotacaoPlataformaCasoDeUso).executar()).toEqual(cotacao);
      expect(falsos.auditoria.registros[0]).toMatchObject({
        acao: 'plataforma.cotacao_atualizada',
        dados: {
          antes: { valor: '5.430000', referenciaEm: '2026-12-02' },
          depois: { valor: '5.4321', referenciaEm: '2026-12-03' },
        },
      });
      expect(
        await codigoDoErro(() =>
          atualizar.executar({ valor: '5.43215', referenciaEm: '2026-12-03', ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_COTACAO_INVALIDA');
      expect(falsos.provedores.chamadas).toEqual(['cotacao:5.4321:2026-12-03']);
    });
  });

  describe('organizações e usuários (RF15 a RF20)', () => {
    it('lista e detalha a organização com saldo e contagens', async () => {
      semearOrganizacaoPlataforma(falsos);
      falsos.carteira.saldos.set(ORG_A, { disponivel: reais(5000), reservado: reais(1000) });
      falsos.pedidos.pedidos = [
        pedidoExemplo({ status: 'AGUARDANDO_CODIGO' }),
        pedidoExemplo({ id: PEDIDO_2, status: 'CONCLUIDO' }),
      ];
      falsos.landings.landings = [landingExemplo()];
      falsos.integracoes.bms.set(ORG_A, null);
      falsos.integracoes.chaves.set(ORG_A, 2);

      const pagina = await kit.modulo
        .get(ListarOrganizacoesPlataformaCasoDeUso)
        .executar({ status: 'ATIVA', pagina: 1, tamanho: 20 });
      expect(pagina).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });

      const obter = kit.modulo.get(ObterOrganizacaoPlataformaCasoDeUso);
      const detalhe = await obter.executar({ organizacaoId: ORG_A });
      expect(detalhe.saldo).toEqual({ disponivel: reais(5000), reservado: reais(1000) });
      expect(detalhe.contagens).toEqual({
        pedidosEmAndamento: 1,
        bms: null,
        landings: 1,
        chavesApiAtivas: 2,
      });
      expect(detalhe.totalMembros).toBe(1);
      expect(await codigoDoErro(() => obter.executar({ organizacaoId: ORG_B }))).toBe(
        'PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA',
      );
    });

    it('bloqueia e desbloqueia a organização com motivo validado', async () => {
      semearOrganizacaoPlataforma(falsos);
      const alterar = kit.modulo.get(AlterarBloqueioOrganizacaoCasoDeUso);

      const bloqueada = await alterar.executar({
        organizacaoId: ORG_A,
        bloquear: true,
        motivo: `  ${MOTIVO}  `,
        ator: ATOR,
      });
      expect(bloqueada.organizacao).toMatchObject({ status: 'BLOQUEADA', bloqueioMotivo: MOTIVO });
      const ativa = await alterar.executar({
        organizacaoId: ORG_A,
        bloquear: false,
        motivo: MOTIVO,
        ator: ATOR,
      });
      expect(ativa.organizacao.status).toBe('ATIVA');
      expect(falsos.organizacoes.mudancas.map((m) => [m.tipo, m.entrada.motivo])).toEqual([
        ['bloquear', MOTIVO],
        ['desbloquear', MOTIVO],
      ]);
      expect(
        await codigoDoErro(() =>
          alterar.executar({ organizacaoId: ORG_A, bloquear: true, motivo: 'curto', ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_MOTIVO_OBRIGATORIO');
      expect(
        await codigoDoErro(() =>
          alterar.executar({ organizacaoId: ORG_B, bloquear: true, motivo: MOTIVO, ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA');
    });

    it('lista, detalha, bloqueia e desbloqueia usuário', async () => {
      falsos.usuarios.usuarios = [usuarioExemplo()];
      falsos.organizacoes.vinculos.set(USUARIO_CLIENTE, [
        { organizacaoId: ORG_A, nome: 'Loja Azul', perfil: 'ADMIN', status: 'ATIVA' },
      ]);
      const pagina = await kit.modulo
        .get(ListarUsuariosPlataformaCasoDeUso)
        .executar({ status: 'ATIVO', pagina: 1, tamanho: 20 });
      expect(pagina.itens.map((u) => u.id)).toEqual([USUARIO_CLIENTE]);

      const obter = kit.modulo.get(ObterUsuarioPlataformaCasoDeUso);
      const detalhe = await obter.executar({ usuarioId: USUARIO_CLIENTE });
      expect(detalhe.organizacoes).toEqual([
        { organizacaoId: ORG_A, nome: 'Loja Azul', perfil: 'ADMIN', status: 'ATIVA' },
      ]);
      expect(await codigoDoErro(() => obter.executar({ usuarioId: USUARIO_SA }))).toBe(
        'PLATAFORMA_USUARIO_NAO_ENCONTRADO',
      );

      const alterar = kit.modulo.get(AlterarBloqueioUsuarioCasoDeUso);
      const bloqueado = await alterar.executar({
        usuarioId: USUARIO_CLIENTE,
        bloquear: true,
        motivo: MOTIVO,
        ator: ATOR,
      });
      expect(bloqueado.usuario).toMatchObject({ status: 'BLOQUEADO', bloqueioMotivo: MOTIVO });
      const ativo = await alterar.executar({
        usuarioId: USUARIO_CLIENTE,
        bloquear: false,
        motivo: MOTIVO,
        ator: ATOR,
      });
      expect(ativo.usuario.status).toBe('ATIVO');
      expect(
        await codigoDoErro(() =>
          alterar.executar({ usuarioId: USUARIO_SA, bloquear: true, motivo: MOTIVO, ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_USUARIO_NAO_ENCONTRADO');
      expect(
        await codigoDoErro(() =>
          alterar.executar({ usuarioId: USUARIO_CLIENTE, bloquear: false, motivo: '', ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_MOTIVO_OBRIGATORIO');
    });
  });

  describe('carteira: extrato e ajuste manual (RF22, RF25, RF26)', () => {
    it('extrato filtrado por tipo; organização inexistente: 404', async () => {
      semearOrganizacaoPlataforma(falsos);
      falsos.carteira.lancamentosGravados = [
        { ...lancamentoExemplo(), organizacaoId: ORG_A },
        {
          ...lancamentoExemplo({
            id: 'ajuste',
            tipo: 'AJUSTE',
            referencia: { tipo: 'AJUSTE', id: 'a' },
          }),
          organizacaoId: ORG_A,
        },
      ];
      const listar = kit.modulo.get(ListarLancamentosPlataformaCasoDeUso);
      const ajustes = await listar.executar({
        organizacaoId: ORG_A,
        tipos: ['AJUSTE'],
        pagina: 1,
        tamanho: 20,
      });
      expect(ajustes.itens.map((l) => l.tipo)).toEqual(['AJUSTE']);
      expect(
        await codigoDoErro(() => listar.executar({ organizacaoId: ORG_B, pagina: 1, tamanho: 20 })),
      ).toBe('PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA');
    });

    it('ajuste de +5000 credita; débito que negativa: CARTEIRA_SALDO_INSUFICIENTE', async () => {
      semearOrganizacaoPlataforma(falsos);
      const ajustar = kit.modulo.get(AjustarSaldoManualmenteCasoDeUso);
      const credito = await ajustar.executar({
        organizacaoId: ORG_A,
        valorCentavos: 5000,
        motivo: MOTIVO,
        ator: ATOR,
      });
      expect(credito.saldoDisponivel).toEqual(reais(5000));
      expect(falsos.carteira.ajustes).toEqual([
        { organizacaoId: ORG_A, valor: reais(5000), motivo: MOTIVO, ator: ATOR },
      ]);
      expect(falsos.transacao.confirmadas).toBe(1);
      expect(
        await codigoDoErro(() =>
          ajustar.executar({
            organizacaoId: ORG_A,
            valorCentavos: -10_000,
            motivo: MOTIVO,
            ator: ATOR,
          }),
        ),
      ).toBe('CARTEIRA_SALDO_INSUFICIENTE');
    });

    it('recusa teto, valor zero, motivo curto e organização inexistente; outros erros sobem', async () => {
      semearOrganizacaoPlataforma(falsos);
      const ajustar = kit.modulo.get(AjustarSaldoManualmenteCasoDeUso);
      const casos: [number, string, string, string][] = [
        [1_000_001, MOTIVO, ORG_A, 'PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE'],
        [0, MOTIVO, ORG_A, 'PLATAFORMA_AJUSTE_INVALIDO'],
        [100, 'curto', ORG_A, 'PLATAFORMA_MOTIVO_OBRIGATORIO'],
        [100, MOTIVO, ORG_B, 'PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA'],
      ];
      for (const [valorCentavos, motivo, organizacaoId, codigo] of casos) {
        expect(
          await codigoDoErro(() =>
            ajustar.executar({ organizacaoId, valorCentavos, motivo, ator: ATOR }),
          ),
        ).toBe(codigo);
      }
      falsos.carteira.erroNoAjuste = new ErroDominio({
        codigo: 'CARTEIRA_OUTRO',
        tipo: 'REGRA_NEGOCIO',
        mensagemUsuario: 'x',
      });
      expect(
        await codigoDoErro(() =>
          ajustar.executar({ organizacaoId: ORG_A, valorCentavos: 1, motivo: MOTIVO, ator: ATOR }),
        ),
      ).toBe('CARTEIRA_OUTRO');
      falsos.carteira.erroNoAjuste = new Error('banco fora');
      await expect(
        ajustar.executar({ organizacaoId: ORG_A, valorCentavos: 1, motivo: MOTIVO, ator: ATOR }),
      ).rejects.toThrow('banco fora');
      expect(falsos.carteira.ajustes).toEqual([]);
    });

    it('teto configurável', async () => {
      const pequeno = await criarKitAdministracao({ ajusteMaximoCentavos: 100 });
      semearOrganizacaoPlataforma(pequeno.falsos);
      expect(
        await codigoDoErro(() =>
          pequeno.modulo
            .get(AjustarSaldoManualmenteCasoDeUso)
            .executar({ organizacaoId: ORG_A, valorCentavos: 101, motivo: MOTIVO, ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE');
    });
  });

  describe('pedidos e estorno manual (RF21, RF27, RF28)', () => {
    it('lista com organização, custo, margem e provedor final', async () => {
      semearOrganizacaoPlataforma(falsos);
      falsos.pedidos.pedidos = [
        pedidoExemplo({ capturado: reais(1300), estornado: reais(300) }),
        pedidoExemplo({
          id: PEDIDO_2,
          organizacaoId: ORG_B,
          status: 'EXPIRADO',
          capturado: Dinheiro.zero(),
        }),
      ];
      falsos.provedores.resumos.set(PEDIDO_1, {
        tentativas: 2,
        custo: reais(600),
        provedorFinal: { id: PROVEDOR_SMS24H, codigo: 'SMS24H', nome: 'sms24h' },
      });
      const listar = kit.modulo.get(ListarPedidosPlataformaCasoDeUso);

      const pagina = await listar.executar({ pagina: 1, tamanho: 20 });
      expect(
        pagina.itens.map((item) => [
          item.pedido.id,
          item.organizacao,
          item.custo.centavos,
          item.margem.centavos,
          item.tentativas,
          item.provedorFinal?.codigo ?? null,
        ]),
      ).toEqual([
        [PEDIDO_1, { id: ORG_A, nome: 'Loja Azul' }, 600n, 400n, 2, 'SMS24H'],
        [PEDIDO_2, { id: ORG_B, nome: '' }, 0n, 0n, 0, null],
      ]);
      expect(falsos.provedores.pedidosResumidos).toEqual([[PEDIDO_1, PEDIDO_2]]);

      const vazia = await listar.executar({ status: ['CANCELADO'], pagina: 1, tamanho: 20 });
      expect(vazia.total).toBe(0);
      expect(falsos.provedores.pedidosResumidos).toHaveLength(1);
    });

    it('detalha com tentativas, lançamentos, ativação, custo e margem; inexistente: 404', async () => {
      semearOrganizacaoPlataforma(falsos);
      falsos.pedidos.pedidos = [pedidoExemplo({ capturado: reais(1900) })];
      falsos.provedores.tentativas.set(PEDIDO_1, [tentativaExemplo()]);
      falsos.provedores.resumos.set(PEDIDO_1, {
        tentativas: 1,
        custo: reais(800),
        provedorFinal: { id: PROVEDOR_SMS24H, codigo: 'SMS24H', nome: 'sms24h' },
      });
      falsos.carteira.lancamentosGravados = [{ ...lancamentoExemplo(), organizacaoId: ORG_A }];
      const ativacao = {
        id: 'ativacao-1',
        etapa: 'REGISTRADO',
        status: 'CONCLUIDA',
        nomeExibicao: 'Loja Azul',
        numeroTelefone: '5511999990000',
        erro: null,
        criadoEm: new Date(),
        atualizadoEm: new Date(),
      };
      falsos.integracoes.ativacoes.set(`${ORG_A}:${PEDIDO_1}`, ativacao);
      const obter = kit.modulo.get(ObterPedidoPlataformaCasoDeUso);

      const completo = await obter.executar({ pedidoId: PEDIDO_1 });
      expect(completo.organizacao).toEqual({ id: ORG_A, nome: 'Loja Azul' });
      expect(completo.tentativas).toHaveLength(1);
      expect(completo.lancamentos).toHaveLength(1);
      expect(completo.ativacaoWaba).toBe(ativacao);
      expect(completo.custo).toEqual(reais(800));
      expect(completo.margem).toEqual(reais(1100));
      expect(completo.provedorFinal?.codigo).toBe('SMS24H');

      falsos.pedidos.pedidos.push(pedidoExemplo({ id: PEDIDO_2, organizacaoId: ORG_B }));
      const semTentativa = await obter.executar({ pedidoId: PEDIDO_2 });
      expect(semTentativa).toMatchObject({
        organizacao: { id: ORG_B, nome: '' },
        custo: Dinheiro.zero(),
        provedorFinal: null,
        ativacaoWaba: null,
      });
      expect(await codigoDoErro(() => obter.executar({ pedidoId: 'x' }))).toBe(
        'PLATAFORMA_PEDIDO_NAO_ENCONTRADO',
      );
    });

    it('estorno de 500 em 1300; segundo de 900 passa do máximo de 800', async () => {
      falsos.pedidos.pedidos = [pedidoExemplo({ capturado: reais(1300) })];
      const estornar = kit.modulo.get(EstornarPedidoManualmenteCasoDeUso);

      const estorno = await estornar.executar({
        organizacaoId: ORG_A,
        pedidoId: PEDIDO_1,
        valorCentavos: 500,
        motivo: MOTIVO,
        ator: ATOR,
      });
      expect(estorno.estornadoTotal).toEqual(reais(500));
      expect(estorno.saldoDisponivel).toEqual(reais(5500));
      expect(falsos.auditoria.registros).toEqual([
        {
          acao: 'carteira.estorno_manual',
          ...AUTORIA,
          organizacaoId: ORG_A,
          recursoTipo: 'pedido',
          recursoId: PEDIDO_1,
          dados: {
            motivo: MOTIVO,
            valorCentavos: '500',
            capturadoCentavos: '1300',
            estornadoAntesCentavos: '0',
            estornadoDepoisCentavos: '500',
            lancamentoId: estorno.lancamentoId,
          },
        },
      ]);

      try {
        await estornar.executar({
          organizacaoId: ORG_A,
          pedidoId: PEDIDO_1,
          valorCentavos: 900,
          motivo: MOTIVO,
          ator: ATOR,
        });
        throw new Error('deveria lançar');
      } catch (erro) {
        expect(erro).toMatchObject({
          codigo: 'PLATAFORMA_ESTORNO_INVALIDO',
          extensoes: { maximoEstornavelCentavos: 800 },
        });
      }
      expect(falsos.pedidos.estornos).toHaveLength(1);
    });

    it('sem captura, outra organização, inexistente ou motivo curto', async () => {
      falsos.pedidos.pedidos = [
        pedidoExemplo({ status: 'EXPIRADO', capturado: Dinheiro.zero() }),
        pedidoExemplo({ id: PEDIDO_2, capturado: reais(1000) }),
      ];
      const estornar = kit.modulo.get(EstornarPedidoManualmenteCasoDeUso);
      const casos: [string, string, string, string][] = [
        [ORG_A, PEDIDO_1, MOTIVO, 'PLATAFORMA_ESTORNO_INVALIDO'],
        [ORG_B, PEDIDO_2, MOTIVO, 'PLATAFORMA_PEDIDO_NAO_ENCONTRADO'],
        [ORG_A, 'inexistente', MOTIVO, 'PLATAFORMA_PEDIDO_NAO_ENCONTRADO'],
        [ORG_A, PEDIDO_2, 'curto', 'PLATAFORMA_MOTIVO_OBRIGATORIO'],
      ];
      for (const [organizacaoId, pedidoId, motivo, codigo] of casos) {
        expect(
          await codigoDoErro(() =>
            estornar.executar({ organizacaoId, pedidoId, valorCentavos: 100, motivo, ator: ATOR }),
          ),
        ).toBe(codigo);
      }
      expect(falsos.pedidos.estornos).toEqual([]);
    });
  });

  describe('recargas, landings e auditoria (RF22 a RF24)', () => {
    it('recargas: converte os dias de São Paulo e repassa os filtros', async () => {
      const listar = kit.modulo.get(ListarRecargasPlataformaCasoDeUso);
      await listar.executar({
        organizacaoId: ORG_A,
        status: 'CONFIRMADA',
        de: '2026-12-01',
        ate: '2026-12-01',
        pagina: 2,
        tamanho: 10,
      });
      await listar.executar({ pagina: 1, tamanho: 20 });
      expect(falsos.recargas.filtros).toEqual([
        {
          inicio: new Date('2026-12-01T03:00:00.000Z'),
          fim: new Date('2026-12-02T03:00:00.000Z'),
          organizacaoId: ORG_A,
          status: 'CONFIRMADA',
          pagina: 2,
          tamanho: 10,
        },
        { pagina: 1, tamanho: 20 },
      ]);
      expect(
        await codigoDoErro(() =>
          listar.executar({ de: '2026-12-02', ate: '2026-12-01', pagina: 1, tamanho: 20 }),
        ),
      ).toBe('PLATAFORMA_PERIODO_INVALIDO');
    });

    it('landings: lista, detalha e retira com motivo; inexistente: 404', async () => {
      falsos.landings.landings = [landingExemplo()];
      const pagina = await kit.modulo
        .get(ListarLandingsPlataformaCasoDeUso)
        .executar({ slug: 'azul', pagina: 1, tamanho: 20 });
      expect(pagina.total).toBe(1);

      const obter = kit.modulo.get(ObterLandingPlataformaCasoDeUso);
      expect((await obter.executar({ landingId: LANDING_1 })).landing.id).toBe(LANDING_1);
      expect(await codigoDoErro(() => obter.executar({ landingId: 'x' }))).toBe(
        'PLATAFORMA_LANDING_NAO_ENCONTRADA',
      );

      const retirar = kit.modulo.get(RetirarLandingPlataformaCasoDeUso);
      const retirada = await retirar.executar({ landingId: LANDING_1, motivo: MOTIVO, ator: ATOR });
      expect(retirada.landing).toMatchObject({ status: 'RETIRADA', retiradaMotivo: MOTIVO });
      expect(falsos.landings.retiradas).toEqual([
        { landingId: LANDING_1, motivo: MOTIVO, ator: ATOR },
      ]);
      expect(
        await codigoDoErro(() => retirar.executar({ landingId: 'x', motivo: MOTIVO, ator: ATOR })),
      ).toBe('PLATAFORMA_LANDING_NAO_ENCONTRADA');
      expect(
        await codigoDoErro(() =>
          retirar.executar({ landingId: LANDING_1, motivo: '', ator: ATOR }),
        ),
      ).toBe('PLATAFORMA_MOTIVO_OBRIGATORIO');
    });

    it('auditoria: filtros e período convertido', async () => {
      const listar = kit.modulo.get(ListarAuditoriaPlataformaCasoDeUso);
      await listar.executar({
        acao: 'carteira.ajuste_manual',
        organizacaoId: ORG_A,
        de: '2026-12-01',
        pagina: 1,
        tamanho: 20,
      });
      expect(falsos.trilha.filtros).toEqual([
        {
          acao: 'carteira.ajuste_manual',
          organizacaoId: ORG_A,
          inicio: new Date('2026-12-01T03:00:00.000Z'),
          pagina: 1,
          tamanho: 20,
        },
      ]);
    });
  });

  describe('painel (RF29, RF30)', () => {
    it('massa conhecida: receita 3200, landings 1500, estornos 300, custo 1400, margem 1500 (4687 bps)', async () => {
      falsos.carteira.resumo = {
        receitaPedidos: reais(3200),
        receitaLandings: reais(1500),
        estornos: reais(300),
        estornosPedidos: reais(300),
        ajustesCredito: reais(5000),
        ajustesDebito: Dinheiro.zero(),
      };
      falsos.pedidos.contagem = {
        total: 5,
        porStatus: {
          CRIADO: 1,
          AGUARDANDO_CODIGO: 0,
          CODIGO_RECEBIDO: 1,
          CONCLUIDO: 2,
          CANCELADO: 0,
          EXPIRADO: 1,
        },
      };
      falsos.recargas.resumo = { quantidade: 2, valor: reais(10_000) };
      falsos.provedores.indicadores = [
        {
          id: PROVEDOR_SMS24H,
          codigo: 'SMS24H',
          nome: 'sms24h',
          tentativas: 2,
          sucessos: 2,
          taxaEntregaBps: 10_000,
          tempoMedioAteCodigoSegundos: 40,
          custo: reais(600),
        },
        {
          id: 'fora-da-lista',
          codigo: 'CHIPSMS',
          nome: 'chipsms',
          tentativas: 1,
          sucessos: 1,
          taxaEntregaBps: 10_000,
          tempoMedioAteCodigoSegundos: null,
          custo: reais(800),
        },
      ];

      const painel = await kit.modulo.get(ObterPainelIndicadoresCasoDeUso).executar({});

      expect(painel.periodo).toEqual({
        inicio: new Date('2026-11-03T12:00:00.000Z'),
        fim: falsos.relogio.agora(),
      });
      expect(painel.financeiro).toMatchObject({
        receitaPedidos: reais(3200),
        receitaLandings: reais(1500),
        estornos: reais(300),
        receitaLiquida: reais(4400),
        custoProvedores: reais(1400),
        margem: reais(1500),
        margemBps: 4687,
        ajustesCredito: reais(5000),
      });
      expect(painel.pedidos).toEqual({
        total: 5,
        concluidos: 2,
        expirados: 1,
        cancelados: 0,
        emAndamento: 2,
      });
      expect(painel.recargas).toEqual({ quantidade: 2, valor: reais(10_000) });
      expect(
        painel.provedores.map((p) => [p.codigo, p.ativo, p.saldo?.valorBrlCentavos ?? null]),
      ).toEqual([
        ['SMS24H', true, 8150],
        ['CHIPSMS', false, null],
      ]);
      expect(painel.cotacaoDolar.valor).toBe('5.430000');
      expect(falsos.carteira.periodos).toEqual([painel.periodo]);
    });

    it('período de 367 dias: PLATAFORMA_PERIODO_INVALIDO', async () => {
      const de = new Date('2026-01-01T00:00:00.000Z');
      const ate = new Date('2027-01-03T00:00:00.000Z');
      expect(
        await codigoDoErro(() =>
          kit.modulo.get(ObterPainelIndicadoresCasoDeUso).executar({ de, ate }),
        ),
      ).toBe('PLATAFORMA_PERIODO_INVALIDO');
    });
  });
});
