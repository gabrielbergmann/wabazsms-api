import { beforeEach, describe, expect, it } from '@jest/globals';
import { assinaturaFalsa } from '../../../../../test/falsos/pagamentos';
import {
  type KitPagamentos,
  montarPagamentos as montar,
} from '../../../../../test/falsos/pagamentos-kit';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { manifestoWebhook } from '../../dominio/assinatura-webhook';
import { ErroGatewayPix } from '../../dominio/pagamentos.erros';
import { RecargaConfirmadaEvento } from '../../dominio/pagamentos.eventos';
import { type AdaptadorPix, Recarga, type StatusRecarga } from '../../dominio/recarga.entidade';
import type { CobrancaConsultada } from '../portas/gateway-pix.porta';
import { ATRASO_RECUPERACAO_MS } from './criar-recarga.caso-de-uso';
import { LIMITE_VARREDURA } from './varrer-recargas-pendentes.caso-de-uso';

const R = (centavos: number): Dinheiro => Dinheiro.deCentavos(BigInt(centavos));
const ORG = 'org-1';

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  throw new Error('deveria lançar');
}

type Kit = KitPagamentos;

async function criada(kit: Kit, valor = 5000): Promise<Recarga> {
  return kit.criar.executar({ organizacaoId: ORG, usuarioId: 'u1', valor: R(valor) });
}

function consulta(
  mudancas: Partial<CobrancaConsultada> & { recargaId: string | null },
): CobrancaConsultada {
  return { situacao: 'PAGA', valorPago: R(5000), detalhe: 'processed/accredited', ...mudancas };
}

/** Grava uma recarga direto no repositório, num status qualquer. */
async function gravada(
  kit: Kit,
  status: StatusRecarga,
  mudancas: { referenciaGateway?: string | null; adaptador?: AdaptadorPix; criadoEm?: Date } = {},
): Promise<Recarga> {
  const base = Recarga.criar({
    id: `rec-${String(kit.recargas.linhas.size + 1)}`,
    organizacaoId: ORG,
    usuarioId: 'u1',
    valor: R(5000),
    adaptador: mudancas.adaptador ?? 'MERCADO_PAGO',
    agora: mudancas.criadoEm ?? kit.relogio.agora(),
  });
  const referencia =
    mudancas.referenciaGateway === undefined ? `ORD-${base.id}` : mudancas.referenciaGateway;
  const recarga = Recarga.reconstituir({
    ...base.paraProps(),
    status,
    referenciaGateway: referencia,
  });
  await kit.recargas.inserir(recarga);
  return recarga;
}

describe('casos de uso de pagamentos (spec 004)', () => {
  let kit: Kit;

  beforeEach(() => {
    kit = montar();
  });

  describe('criar recarga (RF19, RF20)', () => {
    it('grava PENDENTE, audita, cria a cobrança com a chave da recarga e guarda o Pix', async () => {
      const recarga = await kit.criar.executar({
        organizacaoId: ORG,
        usuarioId: 'u1',
        valor: R(5000),
        ip: '203.0.113.1',
        rastreio: 'req-1',
      });
      expect(recarga.status).toBe('PENDENTE');
      expect(recarga.temDadosPix).toBe(true);
      expect(kit.gateway.criadas).toEqual([
        {
          recargaId: recarga.id,
          valor: R(5000),
          emailPagador: 'u1@exemplo.dev',
          descricao: 'Recarga WabazSMS',
        },
      ]);
      const gravadaNoBanco = kit.recargas.obter(recarga.id).paraProps();
      expect(gravadaNoBanco).toMatchObject({
        referenciaGateway: `ORD-${recarga.id}`,
        copiaECola: '00020126PIX',
        adaptador: 'MERCADO_PAGO',
      });
      expect(kit.auditoria.entradas).toEqual([
        {
          acao: 'pagamentos.recarga_criada',
          atorTipo: 'USUARIO',
          atorId: 'u1',
          organizacaoId: ORG,
          recursoTipo: 'recarga',
          recursoId: recarga.id,
          ip: '203.0.113.1',
          rastreio: 'req-1',
          dados: { valorCentavos: '5000', adaptador: 'MERCADO_PAGO' },
        },
      ]);
      expect(kit.fila.recuperacoes).toEqual([]);
    });

    it('RF19: valor fora do limite é recusado antes de qualquer coisa', async () => {
      expect(await codigoDoErro(criada(kit, 999))).toBe('CARTEIRA_RECARGA_FORA_DO_LIMITE');
      expect(kit.recargas.linhas.size).toBe(0);
    });

    it('RF18: sem aceite dos Termos é recusado', async () => {
      kit.carteira.aceitos.clear();
      expect(await codigoDoErro(criada(kit))).toBe('CARTEIRA_TERMOS_NAO_ACEITOS');
      expect(kit.gateway.criadas).toHaveLength(0);
    });

    it('RF20: falha do gateway marca FALHOU e responde 502 genérico', async () => {
      kit.gateway.erroCriacao = new ErroGatewayPix('criar', true, 'HTTP 503');
      const promessa = criada(kit);
      await expect(promessa).rejects.toMatchObject({
        codigo: 'PAGAMENTO_COBRANCA_INDISPONIVEL',
        contexto: { temporario: true, detalhe: 'HTTP 503' },
      });
      const [recarga] = [...kit.recargas.linhas.values()];
      expect(recarga?.status).toBe('FALHOU');
      expect(kit.auditoria.entradas).toHaveLength(1);
      expect(kit.auditoria.entradas[0]).not.toHaveProperty('ip');
    });

    it('RF20: cobrança recusada pelo gateway também falha', async () => {
      const padrao = kit.gateway.respostaCriacao;
      kit.gateway.respostaCriacao = (cobranca) => ({
        ...padrao(cobranca),
        situacao: 'FALHOU',
        situacaoGateway: 'failed/rejected',
      });
      expect(await codigoDoErro(criada(kit))).toBe('PAGAMENTO_COBRANCA_INDISPONIVEL');
    });

    it('erro inesperado (não do gateway) propaga sem mascarar', async () => {
      kit.gateway.erroCriacao = new Error('bug');
      await expect(criada(kit)).rejects.toThrow('bug');
    });

    it('ADR-008: order sem dados do Pix agenda a recuperação em 5 s', async () => {
      const padrao = kit.gateway.respostaCriacao;
      kit.gateway.respostaCriacao = (cobranca) => ({
        ...padrao(cobranca),
        copiaECola: null,
        qrCodeBase64: null,
        linkPagamento: null,
        situacaoGateway: 'processing/in_process',
      });
      const recarga = await criada(kit);
      expect(recarga.temDadosPix).toBe(false);
      expect(kit.fila.recuperacoes).toEqual([
        { recargaId: recarga.id, atrasoMs: ATRASO_RECUPERACAO_MS },
      ]);
    });
  });

  describe('consultas (RF29)', () => {
    it('obter só da própria organização; nula para o Super Admin', async () => {
      const recarga = await criada(kit);
      expect((await kit.obter.executar({ id: recarga.id, organizacaoId: ORG })).id).toBe(
        recarga.id,
      );
      expect((await kit.obter.executar({ id: recarga.id, organizacaoId: null })).id).toBe(
        recarga.id,
      );
      expect(
        await codigoDoErro(kit.obter.executar({ id: recarga.id, organizacaoId: 'org-2' })),
      ).toBe('PAGAMENTO_RECARGA_NAO_ENCONTRADA');
      expect(await codigoDoErro(kit.obter.executar({ id: 'nada', organizacaoId: ORG }))).toBe(
        'PAGAMENTO_RECARGA_NAO_ENCONTRADA',
      );
    });

    it('lista paginada com filtro de status', async () => {
      await criada(kit);
      await gravada(kit, 'CONFIRMADA');
      const pagina = await kit.listar.executar({
        organizacaoId: ORG,
        status: 'PENDENTE',
        pagina: 1,
        tamanho: 10,
      });
      expect(pagina).toMatchObject({ total: 1, pagina: 1, tamanho: 10 });
      expect(
        (await kit.listar.executar({ organizacaoId: null, pagina: 1, tamanho: 10 })).total,
      ).toBe(2);
    });

    it('spec 010: período na listagem e resumo das confirmadas pela data de confirmação', async () => {
      const agora = kit.relogio.agora();
      const depois = new Date(agora.getTime() + 60_000);
      await criada(kit);
      const confirmada = await gravada(kit, 'CONFIRMADA');
      await kit.recargas.salvar(
        Recarga.reconstituir({ ...confirmada.paraProps(), confirmadaEm: agora }),
      );
      await gravada(kit, 'CONFIRMADA', { criadoEm: depois });
      const noPeriodo = await kit.listar.executar({
        organizacaoId: null,
        inicio: agora,
        fim: depois,
        pagina: 1,
        tamanho: 10,
      });
      expect(noPeriodo.total).toBe(2);
      expect(
        await kit.resumir.executar({ inicio: agora, fim: new Date(depois.getTime() + 1) }),
      ).toEqual({ quantidade: 1, valorCentavos: 5000n });
      expect(await kit.resumir.executar({ inicio: depois, fim: depois })).toEqual({
        quantidade: 0,
        valorCentavos: 0n,
      });
    });
  });

  describe('webhook (RF21)', () => {
    const agoraTs = (): string => String(kit.relogio.agora().getTime());
    const assinar = (dataId: string | undefined, requestId: string | undefined, ts: string) =>
      `ts=${ts},v1=${assinaturaFalsa(manifestoWebhook(dataId, requestId, ts))}`;

    it('assinatura válida enfileira a conciliação da order', async () => {
      const ts = agoraTs();
      const resultado = await kit.receber.executar({
        assinatura: assinar('ORD01ABC', 'req-1', ts),
        requestId: 'req-1',
        dataId: 'ORD01ABC',
        tipo: 'order',
      });
      expect(resultado).toBe('ENFILEIRADA');
      expect(kit.validador.manifestos).toEqual([`id:ord01abc;request-id:req-1;ts:${ts};`]);
      expect(kit.fila.conciliacoes).toEqual([{ referenciaGateway: 'ORD01ABC', origem: ts }]);
    });

    it('tipo diferente de order ou sem data.id é aceito e ignorado', async () => {
      const ts = agoraTs();
      expect(
        await kit.receber.executar({
          assinatura: assinar('123', undefined, ts),
          requestId: undefined,
          dataId: '123',
          tipo: 'payment',
        }),
      ).toBe('IGNORADA');
      expect(
        await kit.receber.executar({
          assinatura: assinar(undefined, undefined, ts),
          requestId: undefined,
          dataId: undefined,
          tipo: 'order',
        }),
      ).toBe('IGNORADA');
      expect(
        await kit.receber.executar({
          assinatura: assinar('', undefined, ts),
          requestId: undefined,
          dataId: '',
          tipo: 'order',
        }),
      ).toBe('IGNORADA');
      expect(kit.fila.conciliacoes).toHaveLength(0);
    });

    it('recusa cabeçalho ausente, fora do horário ou assinatura errada', async () => {
      const base = { requestId: 'req-1', dataId: 'ORD01', tipo: 'order' };
      const erro = async (assinatura: string | undefined): Promise<unknown> => {
        try {
          await kit.receber.executar({ ...base, assinatura });
        } catch (e) {
          return e;
        }
        return null;
      };
      expect(await erro(undefined)).toMatchObject({
        codigo: 'PAGAMENTO_WEBHOOK_ASSINATURA_INVALIDA',
        contexto: { motivo: 'CABECALHO' },
      });
      const velho = String(kit.relogio.agora().getTime() - 301_000);
      expect(await erro(assinar('ORD01', 'req-1', velho))).toMatchObject({
        contexto: { motivo: 'HORARIO' },
      });
      expect(await erro(`ts=${agoraTs()},v1=abcdef`)).toMatchObject({
        contexto: { motivo: 'ASSINATURA' },
      });
      expect(kit.fila.conciliacoes).toHaveLength(0);
    });
  });

  describe('conciliação (fluxo 4)', () => {
    it('RF22 a RF24: paga com o valor certo credita, confirma, audita e avisa depois', async () => {
      const recarga = await criada(kit);
      const referencia = `ORD-${recarga.id}`;
      kit.gateway.consultas.set(referencia, consulta({ recargaId: recarga.id }));
      kit.relogio.avancarSegundos(60);
      expect(await kit.conciliar.executar({ referenciaGateway: referencia })).toBe('CONFIRMADA');
      const props = kit.recargas.obter(recarga.id).paraProps();
      expect(props).toMatchObject({
        status: 'CONFIRMADA',
        confirmadaEm: kit.relogio.agora(),
        situacaoGateway: 'processed/accredited',
      });
      expect(props.valorPago?.centavos).toBe(5000n);
      expect(kit.carteira.creditos.get(recarga.id)).toBe(5000n);
      expect(kit.auditoria.entradas.at(-1)).toEqual({
        acao: 'carteira.recarga_confirmada',
        atorTipo: 'SISTEMA',
        organizacaoId: ORG,
        recursoTipo: 'recarga',
        recursoId: recarga.id,
        dados: { valorCentavos: '5000', statusAnterior: 'PENDENTE' },
      });
      const [evento] = kit.publicador.eventos;
      expect(evento).toBeInstanceOf(RecargaConfirmadaEvento);
      expect(evento).toMatchObject({
        recargaId: recarga.id,
        organizacaoId: ORG,
        usuarioId: 'u1',
        valorCentavos: 5000n,
        saldoDisponivelCentavos: 5000n,
      });
      expect(kit.avisos.confirmadas).toEqual([
        {
          recargaId: recarga.id,
          organizacaoId: ORG,
          usuarioId: 'u1',
          valor: R(5000),
          saldoDisponivel: R(5000),
          confirmadaEm: kit.relogio.agora(),
        },
      ]);
      expect(kit.recargas.bloqueios).toEqual([recarga.id]);
    });

    it('RF23: notificação repetida não credita de novo nem avisa de novo', async () => {
      const recarga = await criada(kit);
      const referencia = `ORD-${recarga.id}`;
      kit.gateway.consultas.set(referencia, consulta({ recargaId: recarga.id }));
      await kit.conciliar.executar({ referenciaGateway: referencia });
      expect(await kit.conciliar.executar({ referenciaGateway: referencia })).toBe('SEM_MUDANCA');
      expect(kit.carteira.saldo).toBe(5000n);
      expect(kit.avisos.confirmadas).toHaveLength(1);
      expect(kit.publicador.eventos).toHaveLength(1);
    });

    it('RF25: pagamento depois de EXPIRADA ou FALHOU credita do mesmo jeito', async () => {
      for (const status of ['EXPIRADA', 'FALHOU'] as const) {
        const recarga = await gravada(kit, status);
        kit.gateway.consultas.set(`ORD-${recarga.id}`, consulta({ recargaId: recarga.id }));
        expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${recarga.id}` })).toBe(
          'CONFIRMADA',
        );
        expect(kit.auditoria.entradas.at(-1)?.dados).toMatchObject({ statusAnterior: status });
      }
      expect(kit.carteira.saldo).toBe(10_000n);
    });

    it('order criada num tempo esgotado: acha pelo external_reference e grava a referência', async () => {
      const recarga = await gravada(kit, 'FALHOU', { referenciaGateway: null });
      kit.gateway.consultas.set('ORD-NOVA', consulta({ recargaId: recarga.id }));
      expect(await kit.conciliar.executar({ referenciaGateway: 'ORD-NOVA' })).toBe('CONFIRMADA');
      expect(kit.recargas.obter(recarga.id).referenciaGateway).toBe('ORD-NOVA');
    });

    it('aguardando sem referência gravada só grava a referência', async () => {
      const recarga = await gravada(kit, 'PENDENTE', { referenciaGateway: null });
      kit.gateway.consultas.set(
        'ORD-NOVA',
        consulta({
          recargaId: recarga.id,
          situacao: 'AGUARDANDO',
          valorPago: null,
          detalhe: 'action_required/waiting_transfer',
        }),
      );
      expect(await kit.conciliar.executar({ referenciaGateway: 'ORD-NOVA' })).toBe('SEM_MUDANCA');
      expect(kit.recargas.obter(recarga.id).paraProps()).toMatchObject({
        referenciaGateway: 'ORD-NOVA',
        status: 'PENDENTE',
        situacaoGateway: 'action_required/waiting_transfer',
      });
    });

    it('aguardando com referência gravada não grava nada', async () => {
      const recarga = await gravada(kit, 'PENDENTE');
      const antes = kit.recargas.obter(recarga.id);
      kit.gateway.consultas.set(
        `ORD-${recarga.id}`,
        consulta({ recargaId: recarga.id, situacao: 'AGUARDANDO' }),
      );
      expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${recarga.id}` })).toBe(
        'SEM_MUDANCA',
      );
      expect(kit.recargas.obter(recarga.id)).toBe(antes);
    });

    it('RF22: order desconhecida, de outra recarga, de outro adaptador ou sem external_reference é ignorada', async () => {
      const recarga = await gravada(kit, 'PENDENTE');
      kit.gateway.consultas.set(`ORD-${recarga.id}`, consulta({ recargaId: 'outra' }));
      expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${recarga.id}` })).toBe(
        'DESCONHECIDA',
      );

      kit.gateway.consultas.set('ORD-X', consulta({ recargaId: null }));
      expect(await kit.conciliar.executar({ referenciaGateway: 'ORD-X' })).toBe('DESCONHECIDA');

      kit.gateway.consultas.set('ORD-Y', consulta({ recargaId: 'inexistente' }));
      expect(await kit.conciliar.executar({ referenciaGateway: 'ORD-Y' })).toBe('DESCONHECIDA');

      const simulada = await gravada(kit, 'PENDENTE', {
        referenciaGateway: null,
        adaptador: 'SIMULADO',
      });
      kit.gateway.consultas.set('ORD-Z', consulta({ recargaId: simulada.id }));
      expect(await kit.conciliar.executar({ referenciaGateway: 'ORD-Z' })).toBe('DESCONHECIDA');

      kit.gateway.consultas.set('ORD-W', consulta({ recargaId: recarga.id }));
      expect(await kit.conciliar.executar({ referenciaGateway: 'ORD-W' })).toBe('DESCONHECIDA');
      expect(kit.carteira.saldo).toBe(0n);
    });

    it('recarga que some entre a busca e o bloqueio é tratada como desconhecida', async () => {
      const recarga = await gravada(kit, 'PENDENTE');
      kit.gateway.consultas.set(`ORD-${recarga.id}`, consulta({ recargaId: recarga.id }));
      const bloquear = kit.recargas.bloquearPorId.bind(kit.recargas);
      kit.recargas.bloquearPorId = async (id) => {
        await bloquear(id);
        return null;
      };
      expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${recarga.id}` })).toBe(
        'DESCONHECIDA',
      );
    });

    it('RF26: valor divergente vai para análise, audita e avisa os Super Admins', async () => {
      const recarga = await gravada(kit, 'PENDENTE');
      kit.gateway.consultas.set(
        `ORD-${recarga.id}`,
        consulta({ recargaId: recarga.id, valorPago: R(4000) }),
      );
      expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${recarga.id}` })).toBe(
        'EM_ANALISE',
      );
      expect(kit.recargas.obter(recarga.id).paraProps()).toMatchObject({
        status: 'EM_ANALISE',
        motivoAnalise: 'VALOR_DIVERGENTE',
      });
      expect(kit.auditoria.entradas.at(-1)).toMatchObject({
        acao: 'pagamentos.recarga_em_analise',
        dados: { motivo: 'VALOR_DIVERGENTE', valorCentavos: '5000', valorPagoCentavos: '4000' },
      });
      expect(kit.avisos.emAnalise).toEqual([{ recargaId: recarga.id, organizacaoId: ORG }]);
      expect(kit.carteira.saldo).toBe(0n);
    });

    it('RF26: devolução de recarga confirmada vai para análise sem debitar', async () => {
      const recarga = await gravada(kit, 'CONFIRMADA');
      kit.gateway.consultas.set(
        `ORD-${recarga.id}`,
        consulta({
          recargaId: recarga.id,
          situacao: 'ESTORNADA',
          valorPago: null,
          detalhe: 'refunded/refunded',
        }),
      );
      expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${recarga.id}` })).toBe(
        'EM_ANALISE',
      );
      expect(kit.auditoria.entradas.at(-1)?.dados).toMatchObject({
        motivo: 'ESTORNADA_APOS_CONFIRMAR',
        valorPagoCentavos: null,
      });
    });

    it('RF27: expirada ou cancelada marca EXPIRADA; falha do gateway marca FALHOU', async () => {
      const expira = await gravada(kit, 'PENDENTE');
      kit.gateway.consultas.set(
        `ORD-${expira.id}`,
        consulta({ recargaId: expira.id, situacao: 'EXPIRADA', detalhe: 'expired/expired' }),
      );
      expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${expira.id}` })).toBe(
        'EXPIRADA',
      );
      expect(kit.recargas.obter(expira.id).status).toBe('EXPIRADA');

      const falha = await gravada(kit, 'PENDENTE');
      kit.gateway.consultas.set(
        `ORD-${falha.id}`,
        consulta({ recargaId: falha.id, situacao: 'FALHOU', detalhe: 'failed/rejected' }),
      );
      expect(await kit.conciliar.executar({ referenciaGateway: `ORD-${falha.id}` })).toBe('FALHOU');
      expect(kit.recargas.obter(falha.id).status).toBe('FALHOU');
    });

    it('erro do gateway propaga para o BullMQ repetir', async () => {
      kit.gateway.erroConsulta = new ErroGatewayPix('consultar', true, 'HTTP 503');
      await expect(kit.conciliar.executar({ referenciaGateway: 'ORD01' })).rejects.toBeInstanceOf(
        ErroGatewayPix,
      );
    });

    it('falha depois de creditar desfaz os avisos (nada sai antes do commit)', async () => {
      const recarga = await gravada(kit, 'PENDENTE');
      kit.gateway.consultas.set(`ORD-${recarga.id}`, consulta({ recargaId: recarga.id }));
      kit.auditoria.registrar = () => Promise.reject(new Error('auditoria fora'));
      await expect(
        kit.conciliar.executar({ referenciaGateway: `ORD-${recarga.id}` }),
      ).rejects.toThrow('auditoria fora');
      expect(kit.avisos.confirmadas).toHaveLength(0);
    });
  });

  describe('recuperar cobrança (ADR-008)', () => {
    it('chama de novo com a mesma chave e grava os dados do Pix', async () => {
      const recarga = await gravada(kit, 'PENDENTE', { referenciaGateway: null });
      expect(await kit.recuperar.executar({ recargaId: recarga.id })).toBe('RECUPERADA');
      expect(kit.gateway.criadas[0]?.recargaId).toBe(recarga.id);
      expect(kit.recargas.obter(recarga.id).temDadosPix).toBe(true);
    });

    it('ignora recarga inexistente, não pendente ou que já tem Pix', async () => {
      expect(await kit.recuperar.executar({ recargaId: 'nada' })).toBe('IGNORADA');
      const confirmada = await gravada(kit, 'CONFIRMADA');
      expect(await kit.recuperar.executar({ recargaId: confirmada.id })).toBe('IGNORADA');
      const comPix = await criada(kit);
      expect(await kit.recuperar.executar({ recargaId: comPix.id })).toBe('IGNORADA');
      expect(kit.gateway.criadas).toHaveLength(1);
    });

    it('ignora se a recarga deixou de estar pendente durante a chamada', async () => {
      const recarga = await gravada(kit, 'PENDENTE', { referenciaGateway: null });
      const criar = kit.gateway.criarCobranca.bind(kit.gateway);
      kit.gateway.criarCobranca = async (cobranca) => {
        const resposta = await criar(cobranca);
        const atual = kit.recargas.obter(recarga.id);
        atual.expirar('expired/expired', kit.relogio.agora());
        return resposta;
      };
      expect(await kit.recuperar.executar({ recargaId: recarga.id })).toBe('IGNORADA');
    });

    it('ainda sem dados do Pix: erro temporário para repetir', async () => {
      const recarga = await gravada(kit, 'PENDENTE', { referenciaGateway: null });
      const padrao = kit.gateway.respostaCriacao;
      kit.gateway.respostaCriacao = (cobranca) => ({ ...padrao(cobranca), copiaECola: null });
      await expect(kit.recuperar.executar({ recargaId: recarga.id })).rejects.toMatchObject({
        temporario: true,
      });
      expect(kit.recargas.obter(recarga.id).referenciaGateway).toBe(`ORD-${recarga.id}`);
    });
  });

  describe('varredura (RF28)', () => {
    it('concilia as pendentes com referência e recupera as sem referência há mais de 2 min', async () => {
      const comReferencia = await gravada(kit, 'PENDENTE');
      const antiga = await gravada(kit, 'PENDENTE', {
        referenciaGateway: null,
        criadoEm: new Date(kit.relogio.agora().getTime() - 121_000),
      });
      await gravada(kit, 'PENDENTE', { referenciaGateway: null });
      await gravada(kit, 'PENDENTE', { adaptador: 'SIMULADO' });
      await gravada(kit, 'CONFIRMADA');
      expect(await kit.varrer.executar()).toEqual({ conciliacoes: 1, recuperacoes: 1 });
      const janela = `varredura-${String(Math.floor(kit.relogio.agora().getTime() / 1000))}`;
      expect(kit.fila.conciliacoes).toEqual([
        { referenciaGateway: `ORD-${comReferencia.id}`, origem: janela },
      ]);
      expect(kit.fila.recuperacoes).toEqual([{ recargaId: antiga.id, atrasoMs: 0 }]);
      expect(LIMITE_VARREDURA).toBe(500);
    });
  });

  describe('simular pagamento (RF30)', () => {
    let simulado: Kit;

    beforeEach(() => {
      simulado = montar('SIMULADO');
    });

    it('marca como paga com o valor da recarga e enfileira a conciliação', async () => {
      const recarga = await criada(simulado);
      await simulado.simular.executar({ recargaId: recarga.id, organizacaoId: ORG });
      const referencia = `ORD-${recarga.id}`;
      expect(simulado.pix.pagos.get(referencia)).toBe(5000n);
      expect(simulado.fila.conciliacoes).toEqual([
        {
          referenciaGateway: referencia,
          origem: `simulacao-${String(simulado.relogio.agora().getTime())}`,
        },
      ]);
    });

    it('aceita valor pago diferente para testar divergência', async () => {
      const recarga = await criada(simulado);
      await simulado.simular.executar({
        recargaId: recarga.id,
        organizacaoId: ORG,
        valorPago: R(100),
      });
      expect(simulado.pix.pagos.get(`ORD-${recarga.id}`)).toBe(100n);
    });

    it('com o adaptador real responde 404', async () => {
      const recarga = await criada(kit);
      expect(
        await codigoDoErro(kit.simular.executar({ recargaId: recarga.id, organizacaoId: ORG })),
      ).toBe('PAGAMENTO_SIMULACAO_INDISPONIVEL');
    });

    it('recarga de outra organização, real ou não pendente é recusada', async () => {
      const recarga = await criada(simulado);
      expect(
        await codigoDoErro(
          simulado.simular.executar({ recargaId: recarga.id, organizacaoId: 'org-2' }),
        ),
      ).toBe('PAGAMENTO_RECARGA_NAO_ENCONTRADA');
      const real = await gravada(simulado, 'PENDENTE');
      expect(
        await codigoDoErro(simulado.simular.executar({ recargaId: real.id, organizacaoId: ORG })),
      ).toBe('PAGAMENTO_SIMULACAO_INDISPONIVEL');
      const confirmada = await gravada(simulado, 'CONFIRMADA', { adaptador: 'SIMULADO' });
      expect(
        await codigoDoErro(
          simulado.simular.executar({ recargaId: confirmada.id, organizacaoId: ORG }),
        ),
      ).toBe('PAGAMENTO_RECARGA_NAO_PENDENTE');
      const semCobranca = await gravada(simulado, 'PENDENTE', {
        adaptador: 'SIMULADO',
        referenciaGateway: null,
      });
      expect(
        await codigoDoErro(
          simulado.simular.executar({ recargaId: semCobranca.id, organizacaoId: ORG }),
        ),
      ).toBe('PAGAMENTO_RECARGA_NAO_PENDENTE');
      simulado.pix.existe = false;
      expect(
        await codigoDoErro(
          simulado.simular.executar({ recargaId: recarga.id, organizacaoId: ORG }),
        ),
      ).toBe('PAGAMENTO_RECARGA_NAO_PENDENTE');
    });
  });
});
