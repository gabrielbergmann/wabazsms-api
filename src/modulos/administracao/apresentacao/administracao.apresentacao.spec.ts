import { beforeEach, describe, expect, it } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import {
  criarKitAdministracao,
  type FalsosAdministracao,
  type KitAdministracao,
  LANDING_1,
  landingExemplo,
  lancamentoExemplo,
  MOTIVO,
  ORG_A,
  PEDIDO_1,
  PROVEDOR_SMS24H,
  pedidoExemplo,
  semearOrganizacaoPlataforma,
  tentativaExemplo,
  USUARIO_CLIENTE,
  USUARIO_SA,
  usuarioExemplo,
} from '../../../../test/falsos/administracao';
import { METADADO_PERMISSOES } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { CONTROLADORES_ADMINISTRACAO } from '../administracao.modulo';
import { atorDaRequisicao, ehPrazoLanding, paraCotacao, paraPainel } from './mapeadores';
import { PlataformaAuditoriaControlador } from './plataforma-auditoria.controlador';
import { PlataformaCotacaoControlador } from './plataforma-cotacao.controlador';
import { PlataformaLandingsControlador } from './plataforma-landings.controlador';
import { PlataformaOrganizacoesControlador } from './plataforma-organizacoes.controlador';
import { PlataformaPainelControlador } from './plataforma-painel.controlador';
import { PlataformaPedidosControlador } from './plataforma-pedidos.controlador';
import { PlataformaPrecosControlador } from './plataforma-precos.controlador';
import { PlataformaProvedoresControlador } from './plataforma-provedores.controlador';
import { PlataformaRecargasControlador } from './plataforma-recargas.controlador';
import { PlataformaUsuariosControlador } from './plataforma-usuarios.controlador';
import {
  atualizarProvedorEsquema,
  credenciaisProvedorEsquema,
  landingDetalheEsquema,
  listaPrecosLandingEsquema,
  listaPrecosNiveisEsquema,
  listaProvedoresEsquema,
  listarPedidosEsquema,
  motivoEsquema,
  organizacaoDetalheEsquema,
  paginaAuditoriaEsquema,
  paginaLancamentosEsquema,
  paginaLandingsEsquema,
  paginaOrganizacoesEsquema,
  paginaPedidosEsquema,
  paginaRecargasEsquema,
  paginaUsuariosEsquema,
  painelRespostaEsquema,
  pedidoDetalheEsquema,
  prazoHorasEsquema,
  usuarioDetalheEsquema,
} from './plataforma.esquemas';
import { RespostasErro } from './respostas-erro.decorator';

/** Chave dos metadados do `@ApiResponse` (não exportada pelo pacote). */
const METADADO_RESPOSTAS_SWAGGER = 'swagger/apiResponse';

const SUPER_ADMIN: UsuarioAutenticado = {
  usuarioId: USUARIO_SA,
  sessaoId: 's1',
  organizacaoId: null,
  perfilPlataforma: 'SUPER_ADMIN',
  segundoFatorVerificado: true,
  emailConfirmado: true,
  cadastroCompleto: true,
  doisFatoresAtivo: true,
  ip: '203.0.113.9',
  requestId: 'req-1',
};

const reais = (centavos: number): Dinheiro => Dinheiro.deCentavosNumero(centavos);
const UUID_EXTRA = '0193a3f2-0000-7000-8000-00000000f0f0';

/** Nenhuma resposta da plataforma leva estes campos (RNF04, RF06, RF16, RF21). */
const PROIBIDOS = [
  'codigoRecebido"',
  'credencial"',
  'segredoWebhook',
  'senha',
  'segredoTotp',
  'textoSms',
  '52998224725',
  '12345678000195',
];

function semCamposProibidos(resposta: unknown): void {
  const texto = JSON.stringify(resposta);
  for (const proibido of PROIBIDOS) expect(texto).not.toContain(proibido);
}

async function erroDe(acao: () => Promise<unknown>): Promise<ErroDominio> {
  try {
    await acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('administração da plataforma: apresentação (spec 010)', () => {
  let kit: KitAdministracao;
  let falsos: FalsosAdministracao;

  beforeEach(async () => {
    kit = await criarKitAdministracao();
    falsos = kit.falsos;
  });

  describe('permissões declaradas (RF01 a RF03)', () => {
    const reflector = new Reflector();
    const permissaoDe = (classe: object, metodo: string): unknown => {
      const prototipo = (classe as { prototype: Record<string, unknown> }).prototype;
      return reflector.getAllAndOverride(METADADO_PERMISSOES, [
        prototipo[metodo] as () => void,
        classe as () => void,
      ]);
    };

    it('toda classe exige plataforma:ler; as escritas pedem a permissão do papel', () => {
      for (const controlador of CONTROLADORES_ADMINISTRACAO) {
        expect(reflector.get(METADADO_PERMISSOES, controlador)).toEqual(['plataforma:ler']);
      }
      expect(permissaoDe(PlataformaProvedoresControlador, 'listar')).toEqual(['plataforma:ler']);
      expect(
        [
          [PlataformaProvedoresControlador, 'atualizar'],
          [PlataformaProvedoresControlador, 'credenciais'],
          [PlataformaProvedoresControlador, 'saldo'],
          [PlataformaPrecosControlador, 'definirNivel'],
          [PlataformaPrecosControlador, 'removerNivel'],
          [PlataformaPrecosControlador, 'definirLanding'],
          [PlataformaCotacaoControlador, 'atualizar'],
        ].map(([classe, metodo]) => permissaoDe(classe as object, metodo as string)),
      ).toEqual(Array.from({ length: 7 }, () => ['plataforma:configurar']));
      expect(
        [
          [PlataformaOrganizacoesControlador, 'ajustar'],
          [PlataformaPedidosControlador, 'estornar'],
        ].map(([classe, metodo]) => permissaoDe(classe as object, metodo as string)),
      ).toEqual([['plataforma:financeiro'], ['plataforma:financeiro']]);
      expect(
        [
          [PlataformaOrganizacoesControlador, 'bloquear'],
          [PlataformaOrganizacoesControlador, 'desbloquear'],
          [PlataformaUsuariosControlador, 'bloquear'],
          [PlataformaUsuariosControlador, 'desbloquear'],
          [PlataformaLandingsControlador, 'retirar'],
        ].map(([classe, metodo]) => permissaoDe(classe as object, metodo as string)),
      ).toEqual(Array.from({ length: 5 }, () => ['plataforma:moderar']));
    });

    it('RespostasErro agrupa os códigos por status com o ProblemaDetalhado', () => {
      class Rotas {
        @RespostasErro(
          ['PLATAFORMA_ACESSO_NEGADO'],
          'PLATAFORMA_SOMENTE_LEITURA',
          'PLATAFORMA_ACESSO_NEGADO',
        )
        rota(): void {
          return undefined;
        }
      }
      const respostas = Reflect.getMetadata(
        METADADO_RESPOSTAS_SWAGGER,
        Rotas.prototype.rota,
      ) as Record<string, { description: string }>;
      expect(Object.keys(respostas)).toEqual(['403']);
      expect(respostas['403']?.description).toBe(
        'Problem Details com `codigo`: `PLATAFORMA_ACESSO_NEGADO`, `PLATAFORMA_SOMENTE_LEITURA`.',
      );
    });
  });

  describe('esquemas de entrada', () => {
    it('PATCH do provedor exige ativo ou prioridade; credenciais e motivo são estritos', () => {
      expect(atualizarProvedorEsquema.safeParse({}).success).toBe(false);
      expect(atualizarProvedorEsquema.safeParse({ prioridade: 0 }).success).toBe(false);
      expect(atualizarProvedorEsquema.safeParse({ ativo: false }).success).toBe(true);
      expect(
        credenciaisProvedorEsquema.safeParse({ credenciais: { credencial: 'x', outro: 'y' } })
          .success,
      ).toBe(false);
      expect(motivoEsquema.safeParse({}).success).toBe(false);
      expect(motivoEsquema.safeParse({ motivo: MOTIVO, extra: 1 }).success).toBe(false);
    });

    it('prazo da landing só 24, 48 ou 72; listagem com padrões de página', () => {
      expect(prazoHorasEsquema.parse({ prazoHoras: '48' })).toEqual({ prazoHoras: 48 });
      expect(prazoHorasEsquema.safeParse({ prazoHoras: '36' }).success).toBe(false);
      expect(ehPrazoLanding(72)).toBe(true);
      expect(ehPrazoLanding(36)).toBe(false);
      expect(listarPedidosEsquema.parse({})).toEqual({ pagina: 1, tamanho: 20 });
      expect(listarPedidosEsquema.safeParse({ status: 'CONCLUIDO,EXPIRADO' }).success).toBe(false);
    });
  });

  describe('controladores', () => {
    it('painel: período informado ou padrão, valores em centavos, provedor sem cadastro', async () => {
      falsos.provedores.indicadores = [
        {
          id: PROVEDOR_SMS24H,
          codigo: 'SMS24H',
          nome: 'sms24h',
          tentativas: 1,
          sucessos: 1,
          taxaEntregaBps: 10_000,
          tempoMedioAteCodigoSegundos: 30,
          custo: reais(600),
        },
      ];
      const controlador = kit.modulo.get(PlataformaPainelControlador);
      const painel = await controlador.obter({
        de: '2026-11-01T00:00:00.000Z',
        ate: '2026-12-01T00:00:00.000Z',
      });
      expect(painelRespostaEsquema.parse(painel)).toEqual(painel);
      expect(painel.periodo).toEqual({
        de: '2026-11-01T00:00:00.000Z',
        ate: '2026-12-01T00:00:00.000Z',
      });
      expect(painel.provedores[0]).toMatchObject({
        identificador: 'SMS24H',
        custoCentavos: 600,
        saldoCentavos: 8150,
        saldoAtualizadoEm: '2026-12-01T10:00:00.000Z',
      });
      expect((await controlador.obter({})).periodo.ate).toBe('2026-12-03T12:00:00.000Z');

      falsos.provedores.provedores = [];
      expect((await controlador.obter({})).provedores[0]).toMatchObject({
        ativo: false,
        saldoCentavos: null,
        saldoAtualizadoEm: null,
      });
    });

    it('provedores: lista sem credencial, atualiza, grava credenciais e pede saldo', async () => {
      const controlador = kit.modulo.get(PlataformaProvedoresControlador);
      const lista = await controlador.listar();
      expect(listaProvedoresEsquema.parse(lista)).toEqual(lista);
      expect(lista.itens.map((p) => [p.identificador, p.saldo?.lidoEm ?? null])).toEqual([
        ['SMS24H', '2026-12-01T10:00:00.000Z'],
        ['SVN', null],
      ]);
      semCamposProibidos(lista);
      expect((await controlador.obter({ id: 'svn' })).identificador).toBe('SVN');

      const atualizado = await controlador.atualizar(
        { id: 'SVN' },
        { ativo: true, prioridade: 3 },
        SUPER_ADMIN,
      );
      expect(atualizado).toMatchObject({ ativo: true, prioridade: 3 });
      await controlador.atualizar({ id: 'SVN' }, { prioridade: 4 }, SUPER_ADMIN);
      await controlador.atualizar({ id: 'SVN' }, { ativo: false }, SUPER_ADMIN);

      const gravadas = await controlador.credenciais(
        { id: 'SMS24H' },
        { credenciais: { credencial: 'chave-secreta', segredoWebhook: 'segredo' } },
        SUPER_ADMIN,
      );
      expect(gravadas).toEqual({
        credenciaisConfiguradas: true,
        credenciaisAtualizadasEm: '2026-12-03T12:00:00.000Z',
      });
      await controlador.credenciais(
        { id: 'SMS24H' },
        { credenciais: { credencial: 'outra' } },
        SUPER_ADMIN,
      );
      expect(await controlador.saldo({ id: 'SMS24H' }, SUPER_ADMIN)).toEqual({
        solicitadoEm: '2026-12-03T12:00:00.000Z',
      });
      expect(falsos.provedores.chamadas).toEqual([
        'prioridade:SVN:3',
        'ativar:SVN',
        'prioridade:SVN:4',
        'desativar:SVN',
        'credenciais:SMS24H:credencial,segredoWebhook',
        'credenciais:SMS24H:credencial',
        'saldo:SMS24H',
      ]);
      expect(falsos.auditoria.registros.every((r) => r.ip === SUPER_ADMIN.ip)).toBe(true);
      expect(falsos.auditoria.registros.every((r) => r.rastreio === 'req-1')).toBe(true);
    });

    it('preços de nível e de landing; prazo desconhecido: VALIDACAO_ENTRADA_INVALIDA', async () => {
      const controlador = kit.modulo.get(PlataformaPrecosControlador);
      const niveis = await controlador.listarNiveis();
      expect(listaPrecosNiveisEsquema.parse(niveis)).toEqual(niveis);
      expect(niveis.itens.map((p) => p.precoCentavos)).toEqual([500, null, 1000]);
      expect(
        await controlador.definirNivel({ nivel: 'SILVER' }, { precoCentavos: 700 }, SUPER_ADMIN),
      ).toMatchObject({ nivel: 'SILVER', precoCentavos: 700, atualizadoPor: USUARIO_SA });
      await controlador.removerNivel({ nivel: 'BRONZE' }, SUPER_ADMIN);
      expect((await controlador.listarNiveis()).itens[0]?.precoCentavos).toBeNull();

      const definido = await controlador.definirLanding(
        { prazoHoras: 48 },
        { precoCentavos: 2500 },
        SUPER_ADMIN,
      );
      expect(definido).toMatchObject({ prazoHoras: 48, precoCentavos: 2500 });
      const landing = await controlador.listarLanding();
      expect(listaPrecosLandingEsquema.parse(landing)).toEqual(landing);
      const erro = await erroDe(() =>
        controlador.definirLanding({ prazoHoras: 36 }, { precoCentavos: 2500 }, SUPER_ADMIN),
      );
      expect(erro.codigo).toBe('VALIDACAO_ENTRADA_INVALIDA');
    });

    it('cotação: lê e informa', async () => {
      const controlador = kit.modulo.get(PlataformaCotacaoControlador);
      expect(await controlador.obter()).toEqual({
        valor: '5.430000',
        referenciaEm: '2026-12-02',
        origem: 'AMBIENTE',
        desatualizada: false,
      });
      expect(
        await controlador.atualizar({ valor: '5.5', referenciaEm: '2026-12-03' }, SUPER_ADMIN),
      ).toMatchObject({ valor: '5.500000', origem: 'REGISTRADA' });
      expect(
        paraCotacao({
          valor: '1',
          referenciaEm: '2026-01-01',
          origem: 'OUTRA',
          desatualizada: true,
        }),
      ).toMatchObject({ origem: 'REGISTRADA', desatualizada: true });
    });

    it('organizações: lista, detalha mascarado, bloqueia, extrato e ajuste', async () => {
      semearOrganizacaoPlataforma(falsos, { telefone: '5511988887777' });
      falsos.carteira.lancamentosGravados = [{ ...lancamentoExemplo(), organizacaoId: ORG_A }];
      const controlador = kit.modulo.get(PlataformaOrganizacoesControlador);

      const pagina = await controlador.listar({
        pagina: 1,
        tamanho: 20,
        busca: '12345678000195',
        status: 'ATIVA',
      });
      expect(paginaOrganizacoesEsquema.parse(pagina)).toEqual(pagina);
      expect(pagina.itens[0]?.documento).toEqual({ tipo: 'CNPJ', numero: '**.345.678/0001-**' });
      await controlador.listar({ pagina: 1, tamanho: 20 });

      const detalhe = await controlador.obter({ id: ORG_A });
      expect(organizacaoDetalheEsquema.parse(detalhe)).toEqual(detalhe);
      semCamposProibidos(detalhe);
      expect(detalhe.membros[0]?.usuarioId).toBe(USUARIO_CLIENTE);

      const bloqueada = await controlador.bloquear({ id: ORG_A }, { motivo: MOTIVO }, SUPER_ADMIN);
      expect(bloqueada).toMatchObject({ status: 'BLOQUEADA', bloqueioMotivo: MOTIVO });
      expect(bloqueada.bloqueadaEm).toBe('2026-12-03T12:00:00.000Z');
      expect(
        (await controlador.desbloquear({ id: ORG_A }, { motivo: MOTIVO }, SUPER_ADMIN)).status,
      ).toBe('ATIVA');

      const extrato = await controlador.lancamentos(
        { id: ORG_A },
        { pagina: 1, tamanho: 20, tipo: 'CAPTURA', de: '2026-12-01', ate: '2026-12-01' },
      );
      expect(paginaLancamentosEsquema.parse(extrato)).toEqual(extrato);
      expect(extrato.itens.map((l) => l.valorCentavos)).toEqual([1000]);
      await controlador.lancamentos({ id: ORG_A }, { pagina: 1, tamanho: 20 });

      expect(
        await controlador.ajustar(
          { organizacaoId: ORG_A },
          { valorCentavos: 5000, motivo: MOTIVO },
          SUPER_ADMIN,
        ),
      ).toMatchObject({ saldoDisponivelCentavos: 5000, saldoReservadoCentavos: 0 });
    });

    it('usuários: lista, detalha sem segredo e bloqueia', async () => {
      falsos.usuarios.usuarios = [
        usuarioExemplo(),
        usuarioExemplo({ id: USUARIO_SA, documento: null, perfilPlataforma: 'SUPER_ADMIN' }),
      ];
      const controlador = kit.modulo.get(PlataformaUsuariosControlador);
      const pagina = await controlador.listar({
        pagina: 1,
        tamanho: 20,
        busca: 'cliente',
        status: 'ATIVO',
        perfilPlataforma: 'SUPER_ADMIN',
      });
      expect(paginaUsuariosEsquema.parse(pagina)).toEqual(pagina);
      await controlador.listar({ pagina: 1, tamanho: 20 });

      const detalhe = await controlador.obter({ id: USUARIO_CLIENTE });
      expect(usuarioDetalheEsquema.parse(detalhe)).toEqual(detalhe);
      expect(detalhe.documento).toEqual({ tipo: 'CPF', numero: '***.982.247-**' });
      semCamposProibidos(detalhe);
      expect((await controlador.obter({ id: USUARIO_SA })).documento).toBeNull();

      const bloqueado = await controlador.bloquear(
        { id: USUARIO_CLIENTE },
        { motivo: MOTIVO },
        SUPER_ADMIN,
      );
      expect(bloqueado.status).toBe('BLOQUEADO');
      expect(
        (await controlador.desbloquear({ id: USUARIO_CLIENTE }, { motivo: MOTIVO }, SUPER_ADMIN))
          .status,
      ).toBe('ATIVO');
    });

    it('pedidos: lista, detalhe sem código recebido (RF21) e estorno', async () => {
      semearOrganizacaoPlataforma(falsos);
      falsos.pedidos.pedidos = [pedidoExemplo({ capturado: reais(1300) })];
      falsos.provedores.tentativas.set(PEDIDO_1, [
        tentativaExemplo(),
        tentativaExemplo({
          id: UUID_EXTRA,
          ordem: 2,
          codigoRecebido: false,
          codigoRecebidoEm: null,
        }),
      ]);
      falsos.provedores.resumos.set(PEDIDO_1, {
        tentativas: 2,
        custo: reais(600),
        provedorFinal: { id: PROVEDOR_SMS24H, codigo: 'SMS24H', nome: 'sms24h' },
      });
      falsos.carteira.lancamentosGravados = [{ ...lancamentoExemplo(), organizacaoId: ORG_A }];
      falsos.integracoes.ativacoes.set(`${ORG_A}:${PEDIDO_1}`, {
        id: UUID_EXTRA,
        etapa: 'REGISTRADO',
        status: 'CONCLUIDA',
        nomeExibicao: 'Loja Azul',
        numeroTelefone: null,
        erro: null,
        criadoEm: new Date('2026-12-01T10:05:00.000Z'),
        atualizadoEm: new Date('2026-12-01T10:06:00.000Z'),
      });
      const controlador = kit.modulo.get(PlataformaPedidosControlador);

      const pagina = await controlador.listar({
        pagina: 1,
        tamanho: 20,
        organizacaoId: ORG_A,
        status: 'CONCLUIDO',
        nivel: 'GOLD',
        de: '2026-12-01',
        ate: '2026-12-01',
      });
      expect(paginaPedidosEsquema.parse(pagina)).toEqual(pagina);
      expect(pagina.itens[0]).toMatchObject({
        custoCentavos: 600,
        margemCentavos: 700,
        provedorFinal: { identificador: 'SMS24H' },
      });
      await controlador.listar({ pagina: 1, tamanho: 20 });

      const detalhe = await controlador.obter({ id: PEDIDO_1 });
      expect(pedidoDetalheEsquema.parse(detalhe)).toEqual(detalhe);
      semCamposProibidos(detalhe);
      expect(detalhe.historicoTentativas.map((t) => t.recebeuCodigo)).toEqual([true, false]);
      expect(detalhe.ativacaoWaba?.criadoEm).toBe('2026-12-01T10:05:00.000Z');
      expect(detalhe.lancamentos).toHaveLength(1);

      falsos.pedidos.pedidos.push(
        pedidoExemplo({ id: UUID_EXTRA, finalizadoEm: null, codigoRecebidoEm: null }),
      );
      const semExtras = await controlador.obter({ id: UUID_EXTRA });
      expect(semExtras).toMatchObject({
        ativacaoWaba: null,
        provedorFinal: null,
        finalizadoEm: null,
      });

      expect(
        await controlador.estornar(
          { organizacaoId: ORG_A, pedidoId: PEDIDO_1 },
          { valorCentavos: 500, motivo: MOTIVO },
          SUPER_ADMIN,
        ),
      ).toMatchObject({ valorEstornadoTotalCentavos: 500, saldoDisponivelCentavos: 5500 });
    });

    it('recargas, landings e auditoria', async () => {
      falsos.recargas.recargas = [
        {
          id: UUID_EXTRA,
          organizacaoId: ORG_A,
          usuarioId: USUARIO_CLIENTE,
          valor: reais(10_000),
          status: 'CONFIRMADA',
          adaptador: 'MERCADO_PAGO',
          expiraEm: null,
          confirmadaEm: new Date('2026-12-01T10:00:00.000Z'),
          valorPago: reais(10_000),
          criadoEm: new Date('2026-12-01T09:59:00.000Z'),
        },
        {
          id: PEDIDO_1,
          organizacaoId: ORG_A,
          usuarioId: USUARIO_CLIENTE,
          valor: reais(5000),
          status: 'PENDENTE',
          adaptador: 'MERCADO_PAGO',
          expiraEm: new Date('2026-12-01T11:00:00.000Z'),
          confirmadaEm: null,
          valorPago: null,
          criadoEm: new Date('2026-12-01T10:00:00.000Z'),
        },
      ];
      const recargas = await kit.modulo.get(PlataformaRecargasControlador).listar({
        pagina: 1,
        tamanho: 20,
        organizacaoId: ORG_A,
        status: 'CONFIRMADA',
        de: '2026-12-01',
        ate: '2026-12-01',
      });
      expect(paginaRecargasEsquema.parse(recargas)).toEqual(recargas);
      expect(recargas.itens.map((r) => r.valorPagoCentavos)).toEqual([10_000]);
      const todas = await kit.modulo
        .get(PlataformaRecargasControlador)
        .listar({ pagina: 1, tamanho: 20 });
      expect(todas.itens.map((r) => r.valorPagoCentavos)).toEqual([10_000, null]);

      falsos.landings.landings = [landingExemplo()];
      falsos.landings.publicacoes.set(LANDING_1, [
        {
          id: UUID_EXTRA,
          tipo: 'PUBLICACAO',
          prazoHoras: 72,
          preco: reais(1500),
          venceEmAntes: null,
          venceEmDepois: new Date('2026-12-04T10:00:00.000Z'),
          criadoPorUsuarioId: USUARIO_CLIENTE,
          criadoEm: new Date('2026-12-01T10:00:00.000Z'),
        },
      ]);
      const landings = kit.modulo.get(PlataformaLandingsControlador);
      const pagina = await landings.listar({
        pagina: 1,
        tamanho: 20,
        organizacaoId: ORG_A,
        status: 'PUBLICADA',
        slug: 'loja',
      });
      expect(paginaLandingsEsquema.parse(pagina)).toEqual(pagina);
      await landings.listar({ pagina: 1, tamanho: 20 });
      const detalhe = await landings.obter({ id: LANDING_1 });
      expect(landingDetalheEsquema.parse(detalhe)).toEqual(detalhe);
      expect(detalhe.publicacoes[0]).toMatchObject({ precoCentavos: 1500, venceEmAntes: null });
      const retirada = await landings.retirar({ id: LANDING_1 }, { motivo: MOTIVO }, SUPER_ADMIN);
      expect(retirada).toMatchObject({ status: 'RETIRADA', retiradaMotivo: MOTIVO });

      falsos.trilha.registros = [
        {
          id: UUID_EXTRA,
          ocorridoEm: new Date('2026-12-02T10:00:00.000Z'),
          acao: 'carteira.ajuste_manual',
          atorTipo: 'USUARIO',
          atorId: USUARIO_SA,
          organizacaoId: ORG_A,
          recursoTipo: 'carteira',
          recursoId: ORG_A,
          ip: '203.0.113.9',
          rastreio: 'req-1',
          dados: { motivo: MOTIVO },
        },
      ];
      const auditoria = kit.modulo.get(PlataformaAuditoriaControlador);
      const registros = await auditoria.listar({
        pagina: 1,
        tamanho: 20,
        acao: 'carteira.ajuste_manual',
        organizacaoId: ORG_A,
        atorId: USUARIO_SA,
        recursoTipo: 'carteira',
        recursoId: ORG_A,
        de: '2026-12-01',
        ate: '2026-12-03',
      });
      expect(paginaAuditoriaEsquema.parse(registros)).toEqual(registros);
      expect(registros.itens[0]?.ocorridoEm).toBe('2026-12-02T10:00:00.000Z');
      await auditoria.listar({ pagina: 1, tamanho: 20 });
      expect(falsos.trilha.filtros[1]).toEqual({ pagina: 1, tamanho: 20 });
    });
  });

  describe('mapeadores', () => {
    it('ator da requisição leva usuário, IP e rastreio', () => {
      expect(atorDaRequisicao(SUPER_ADMIN)).toEqual({
        usuarioId: USUARIO_SA,
        ip: '203.0.113.9',
        rastreio: 'req-1',
      });
    });

    it('painel com provedor fora do catálogo é erro de programação', () => {
      expect(() =>
        paraPainel({
          periodo: { inicio: new Date(0), fim: new Date(1) },
          financeiro: {
            receitaPedidos: Dinheiro.zero(),
            receitaLandings: Dinheiro.zero(),
            estornos: Dinheiro.zero(),
            estornosPedidos: Dinheiro.zero(),
            ajustesCredito: Dinheiro.zero(),
            ajustesDebito: Dinheiro.zero(),
            receitaLiquida: Dinheiro.zero(),
            custoProvedores: Dinheiro.zero(),
            margem: Dinheiro.zero(),
            margemBps: 0,
          },
          pedidos: { total: 0, concluidos: 0, expirados: 0, cancelados: 0, emAndamento: 0 },
          recargas: { quantidade: 0, valor: Dinheiro.zero() },
          provedores: [
            {
              id: UUID_EXTRA,
              codigo: 'XPTO',
              nome: 'xpto',
              ativo: false,
              foraDoRoteamentoAte: null,
              saldo: null,
              tentativas: 0,
              sucessos: 0,
              taxaEntregaBps: 0,
              tempoMedioAteCodigoSegundos: null,
              custo: Dinheiro.zero(),
            },
          ],
          cotacaoDolar: {
            valor: '5.430000',
            referenciaEm: '2026-12-02',
            origem: 'AMBIENTE',
            desatualizada: false,
          },
        }),
      ).toThrow('Provedor fora do catálogo: XPTO');
    });
  });
});
