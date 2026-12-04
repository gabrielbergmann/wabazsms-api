import { describe, expect, it } from '@jest/globals';
import { UnrecoverableError } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import {
  LivroCaixaMemoria,
  opcoesCarteira,
  TermosAceiteMemoria,
} from '../../../../test/falsos/carteira';
import { criarFalsos, semearUsuario } from '../../../../test/falsos/identidade';
import { DestinatariosFalsos, NotificacoesMemoria } from '../../../../test/falsos/notificacoes';
import {
  criarKitOrganizacoes,
  HubTempoRealFalso,
  semearOrganizacao,
} from '../../../../test/falsos/organizacoes';
import { montarPagamentos } from '../../../../test/falsos/pagamentos-kit';
import {
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from '../../../../test/falsos/provedores.falsos';
import { CifradorFalso } from '../../../../test/falsos/identidade';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ConsultarAceiteTermosCasoDeUso } from '../../carteira/aplicacao/casos-de-uso/consultar-aceite-termos.caso-de-uso';
import { CreditarCasoDeUso } from '../../carteira/aplicacao/casos-de-uso/creditar.caso-de-uso';
import { MovimentacaoCarteira } from '../../carteira/aplicacao/casos-de-uso/movimentacao-carteira';
import { BuscarUsuariosPorIdsCasoDeUso } from '../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import { CriarNotificacaoCasoDeUso } from '../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import { EnfileirarEmailCasoDeUso } from '../../notificacoes/aplicacao/casos-de-uso/enfileirar-email.caso-de-uso';
import type { TarefaEmail } from '../../notificacoes/aplicacao/portas/fila-email.porta';
import { ObterOrganizacaoCasoDeUso } from '../../organizacoes/aplicacao/casos-de-uso/obter-organizacao.caso-de-uso';
import { ErroGatewayPix } from '../dominio/pagamentos.erros';
import { AvisosRecargaAdaptador } from './adaptadores/avisos-recarga.adaptador';
import { CarteiraAdaptador, DESCRICAO_CREDITO_RECARGA } from './adaptadores/carteira.adaptador';
import { UsuariosAdaptador } from './adaptadores/usuarios.adaptador';
import { type FilaAdicionar, FilaConciliacaoBullmq } from './filas/fila-conciliacao.bullmq';
import {
  limparParaJobId,
  TAREFA_CONCILIAR_RECARGA,
  TAREFA_RECUPERAR_COBRANCA,
  TAREFA_VARRER_RECARGAS,
} from './filas/filas-pagamentos';
import {
  AgendadorRotinasPagamentos,
  type FilaComAgendador,
  PagamentosProcessador,
} from './filas/pagamentos.processador';

const R = (centavos: number): Dinheiro => Dinheiro.deCentavos(BigInt(centavos));
const logger = (): PinoLogger => new PinoLogger({ pinoHttp: { level: 'silent' } });

class FilaFalsa implements FilaAdicionar, FilaComAgendador {
  readonly adicionados: unknown[][] = [];
  readonly agendados: unknown[][] = [];

  add(...argumentos: unknown[]): Promise<unknown> {
    this.adicionados.push(argumentos);
    return Promise.resolve(null);
  }

  upsertJobScheduler(...argumentos: unknown[]): Promise<unknown> {
    this.agendados.push(argumentos);
    return Promise.resolve(null);
  }
}

function processador(kit = montarPagamentos()): PagamentosProcessador {
  return new PagamentosProcessador(kit.conciliar, kit.recuperar, kit.varrer, logger());
}

describe('filas da recarga', () => {
  it('jobId da conciliação deduplica por referência e origem; recuperação com atraso', async () => {
    const fila = new FilaFalsa();
    const relogio = new RelogioFalso();
    const bullmq = new FilaConciliacaoBullmq(fila, relogio);
    await bullmq.conciliar('ORD:01', '1733227200');
    await bullmq.recuperarCobranca('rec-1', -5);
    expect(fila.adicionados).toEqual([
      [
        TAREFA_CONCILIAR_RECARGA,
        { referenciaGateway: 'ORD:01' },
        { jobId: 'conciliar-ORD-01-1733227200' },
      ],
      [
        TAREFA_RECUPERAR_COBRANCA,
        { recargaId: 'rec-1' },
        { jobId: `recuperar-rec-1-${String(relogio.agora().getTime())}`, delay: 0 },
      ],
    ]);
    expect(limparParaJobId('a'.repeat(150))).toHaveLength(100);
  });

  it('registra o Job Scheduler da varredura sem repetição por backoff', async () => {
    const fila = new FilaFalsa();
    await new AgendadorRotinasPagamentos(fila, {
      varreduraIntervaloSegundos: 120,
    }).onApplicationBootstrap();
    expect(fila.agendados).toEqual([
      [
        TAREFA_VARRER_RECARGAS,
        { every: 120_000 },
        { name: TAREFA_VARRER_RECARGAS, opts: { attempts: 1 } },
      ],
    ]);
  });

  it('processa conciliação (conhecida e desconhecida), recuperação, varredura e tarefa estranha', async () => {
    const kit = montarPagamentos();
    const recarga = await kit.criar.executar({
      organizacaoId: 'org-1',
      usuarioId: 'u1',
      valor: R(5000),
    });
    const referencia = `ORD-${recarga.id}`;
    kit.gateway.consultas.set(referencia, {
      situacao: 'PAGA',
      valorPago: R(5000),
      recargaId: recarga.id,
      detalhe: 'processed/accredited',
    });
    const fila = processador(kit);
    expect(
      await fila.process({
        name: TAREFA_CONCILIAR_RECARGA,
        id: '1',
        data: { referenciaGateway: referencia },
      }),
    ).toBe('CONFIRMADA');
    kit.gateway.consultas.set('ORD-OUTRA', {
      situacao: 'PAGA',
      valorPago: R(5000),
      recargaId: null,
      detalhe: 'processed/accredited',
    });
    expect(
      await fila.process({
        name: TAREFA_CONCILIAR_RECARGA,
        id: '2',
        data: { referenciaGateway: 'ORD-OUTRA' },
      }),
    ).toBe('DESCONHECIDA');
    expect(
      await fila.process({
        name: TAREFA_RECUPERAR_COBRANCA,
        id: '3',
        data: { recargaId: '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61' },
      }),
    ).toBe('IGNORADA');
    expect(await fila.process({ name: TAREFA_VARRER_RECARGAS, id: '4', data: {} })).toBe('0/0');
    expect(await fila.process({ name: 'outra', id: '5', data: {} })).toBe('IGNORADA');
  });

  it('erro definitivo do gateway não repete; temporário e outros erros repetem', async () => {
    const kit = montarPagamentos();
    const fila = processador(kit);
    const tarefa = {
      name: TAREFA_CONCILIAR_RECARGA,
      id: '1',
      data: { referenciaGateway: 'ORD-1' },
    };
    kit.gateway.erroConsulta = new ErroGatewayPix('consultar', false, 'HTTP_404');
    await expect(fila.process(tarefa)).rejects.toBeInstanceOf(UnrecoverableError);
    kit.gateway.erroConsulta = new ErroGatewayPix('consultar', true, 'HTTP_503');
    await expect(fila.process(tarefa)).rejects.toBeInstanceOf(ErroGatewayPix);
    await expect(
      fila.process({ name: TAREFA_CONCILIAR_RECARGA, id: '2', data: {} }),
    ).rejects.toThrow();
  });
});

describe('pontes da recarga para outros módulos', () => {
  it('CarteiraAdaptador credita a recarga pelo livro-caixa e consulta o aceite dos Termos', async () => {
    const livro = new LivroCaixaMemoria();
    const termos = new TermosAceiteMemoria();
    const relogio = new RelogioFalso();
    const opcoes = opcoesCarteira();
    const movimentacao = new MovimentacaoCarteira(
      livro,
      livro,
      new TransacaoFalsa(),
      new HubTempoRealFalso(),
      new GeradorIdSequencial(),
      relogio,
    );
    const adaptador = new CarteiraAdaptador(
      new CreditarCasoDeUso(movimentacao),
      new ConsultarAceiteTermosCasoDeUso(termos, opcoes),
    );
    const saida = await adaptador.creditarRecarga({
      organizacaoId: 'org-1',
      recargaId: 'rec-1',
      valor: R(5000),
    });
    expect(saida.saldoDisponivel.centavos).toBe(5000n);
    expect(livro.lancamentos[0]?.paraProps()).toMatchObject({
      tipo: 'CREDITO',
      referencia: { tipo: 'RECARGA', id: 'rec-1' },
      descricao: DESCRICAO_CREDITO_RECARGA,
      autor: { tipo: 'SISTEMA', id: null },
    });
    expect(await adaptador.termosAceitos('u1')).toBe(false);
    await termos.registrar({
      id: 't1',
      usuarioId: 'u1',
      organizacaoId: 'org-1',
      versao: opcoes.termosVersaoAtual,
      ip: null,
      aceitoEm: relogio.agora(),
    });
    expect(await adaptador.termosAceitos('u1')).toBe(true);
  });

  it('UsuariosAdaptador devolve o e-mail do pagador e falha sem usuário', async () => {
    const falsos = criarFalsos();
    const usuario = semearUsuario(falsos, { email: 'pagador@exemplo.com.br' });
    const adaptador = new UsuariosAdaptador(new BuscarUsuariosPorIdsCasoDeUso(falsos.usuarios));
    expect(await adaptador.emailDe(usuario.id)).toBe('pagador@exemplo.com.br');
    await expect(adaptador.emailDe('inexistente')).rejects.toThrow('não encontrado');
  });

  it('AvisosRecargaAdaptador notifica quem recarrega, manda e-mail e avisa o Super Admin', async () => {
    const identidade = criarFalsos();
    const usuario = semearUsuario(identidade, { nome: 'Ana', email: 'ana@exemplo.com.br' });
    const { modulo, falsos } = await criarKitOrganizacoes();
    const organizacao = await semearOrganizacao(falsos, { nome: 'Loja Exemplo' });
    const notificacoes = new NotificacoesMemoria();
    const destinatarios = new DestinatariosFalsos();
    destinatarios.porPermissao.set(`${organizacao.id}:carteira:recarregar`, [usuario.id]);
    destinatarios.porPerfil.set('SUPER_ADMIN', ['u-super']);
    const tarefas: TarefaEmail[] = [];
    const relogio = new RelogioFalso();
    const transacao = new TransacaoFalsa();
    const adaptador = new AvisosRecargaAdaptador(
      new CriarNotificacaoCasoDeUso(
        notificacoes,
        destinatarios,
        transacao,
        new HubTempoRealFalso(),
        new GeradorIdSequencial(),
        relogio,
      ),
      new EnfileirarEmailCasoDeUso(
        {
          adicionar: (_id, tarefa) => {
            tarefas.push(tarefa);
            return Promise.resolve();
          },
        },
        new CifradorFalso(),
        transacao,
      ),
      new BuscarUsuariosPorIdsCasoDeUso(identidade.usuarios),
      modulo.get(ObterOrganizacaoCasoDeUso),
      { appUrl: 'http://localhost:5180' },
    );
    const aviso = {
      recargaId: 'rec-1',
      organizacaoId: organizacao.id,
      usuarioId: usuario.id,
      valor: R(5000),
      saldoDisponivel: R(25000),
      confirmadaEm: new Date('2026-12-03T15:04:00.000Z'),
    };
    await adaptador.recargaConfirmada(aviso);
    expect(notificacoes.daUsuario(usuario.id)[0]?.paraProps()).toMatchObject({
      tipo: 'carteira.recarga_confirmada',
      link: '/carteira',
      referenciaTipo: 'recarga',
      referenciaId: 'rec-1',
    });
    expect(tarefas).toHaveLength(1);
    expect(tarefas[0]).toMatchObject({
      modelo: 'RECARGA_CONFIRMADA',
      para: 'ana@exemplo.com.br',
      parametros: {
        nome: 'Ana',
        organizacao: 'Loja Exemplo',
        confirmadaEm: '03/12/2026 12:04:00',
        link: 'http://localhost:5180/carteira',
      },
    });

    await adaptador.recargaConfirmada({ ...aviso, recargaId: 'rec-2', usuarioId: 'sumiu' });
    expect(tarefas).toHaveLength(1);

    await adaptador.recargaEmAnalise({ recargaId: 'rec-3', organizacaoId: organizacao.id });
    expect(notificacoes.daUsuario('u-super')[0]?.paraProps()).toMatchObject({
      organizacaoId: null,
      tipo: 'pagamentos.recarga_em_analise',
      link: '/admin/recargas/rec-3',
    });
  });
});
