import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  PUBLICADOR_EVENTOS,
  type PublicadorEventos,
} from '../../../../compartilhado/aplicacao/publicador-eventos.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { decidirConciliacao } from '../../dominio/conciliacao';
import { RecargaConfirmadaEvento } from '../../dominio/pagamentos.eventos';
import type { Recarga } from '../../dominio/recarga.entidade';
import { OPCOES_PAGAMENTOS, type OpcoesPagamentos } from '../opcoes-pagamentos';
import { AVISOS_RECARGA, type AvisosRecargaPorta } from '../portas/avisos-recarga.porta';
import { CARTEIRA_PORTA, type CarteiraPorta } from '../portas/carteira.porta';
import {
  type CobrancaConsultada,
  GATEWAY_PIX,
  type GatewayPixPorta,
} from '../portas/gateway-pix.porta';
import { RECARGA_REPOSITORIO, type RecargaRepositorio } from '../portas/recarga.repositorio';

export type ResultadoConciliacao =
  'CONFIRMADA' | 'EM_ANALISE' | 'EXPIRADA' | 'FALHOU' | 'SEM_MUDANCA' | 'DESCONHECIDA';

/**
 * Fluxo 4 da spec 004 (RF22 a RF27, ADR-009): consulta a order no gateway (nunca confia no
 * corpo do webhook), acha a recarga pela referência ou pelo `external_reference`, bloqueia a
 * linha e aplica a decisão do domínio. O crédito, o `CONFIRMADA` e a auditoria vão na mesma
 * transação; evento, e-mail e notificação só depois do commit. Erro do gateway propaga para
 * o BullMQ repetir.
 */
@Injectable()
export class ConciliarRecargaCasoDeUso {
  constructor(
    @Inject(GATEWAY_PIX) private readonly gateway: GatewayPixPorta,
    @Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio,
    @Inject(CARTEIRA_PORTA) private readonly carteira: CarteiraPorta,
    @Inject(AVISOS_RECARGA) private readonly avisos: AvisosRecargaPorta,
    @Inject(OPCOES_PAGAMENTOS) private readonly opcoes: OpcoesPagamentos,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(PUBLICADOR_EVENTOS) private readonly publicador: PublicadorEventos,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: { referenciaGateway: string }): Promise<ResultadoConciliacao> {
    const consulta = await this.gateway.consultarCobranca(entrada.referenciaGateway);
    const encontrada = await this.localizar(entrada.referenciaGateway, consulta);
    if (encontrada === null) return 'DESCONHECIDA';
    return this.transacao.emTransacao(async () => {
      const recarga = await this.recargas.bloquearPorId(encontrada.id);
      if (recarga === null) return 'DESCONHECIDA';
      return this.aplicar(recarga, entrada.referenciaGateway, consulta);
    });
  }

  /**
   * Pela referência gravada; se ainda não há (order criada num tempo esgotado), pelo
   * `external_reference`, desde que a recarga seja do mesmo adaptador e sem outra order.
   * O `external_reference` precisa ser a própria recarga (RF22).
   */
  private async localizar(
    referenciaGateway: string,
    consulta: CobrancaConsultada,
  ): Promise<Recarga | null> {
    const pelaReferencia = await this.recargas.buscarPorReferencia(
      this.opcoes.adaptador,
      referenciaGateway,
    );
    if (pelaReferencia !== null) {
      return consulta.recargaId === pelaReferencia.id ? pelaReferencia : null;
    }
    if (consulta.recargaId === null) return null;
    const pelaRecarga = await this.recargas.buscarPorId(consulta.recargaId);
    if (pelaRecarga?.adaptador !== this.opcoes.adaptador) return null;
    return pelaRecarga.referenciaGateway === null ? pelaRecarga : null;
  }

  private async aplicar(
    recarga: Recarga,
    referenciaGateway: string,
    consulta: CobrancaConsultada,
  ): Promise<ResultadoConciliacao> {
    const agora = this.relogio.agora();
    const semReferencia = recarga.referenciaGateway === null;
    if (semReferencia) {
      recarga.registrarCobranca(
        {
          referenciaGateway,
          pagamentoGatewayId: null,
          copiaECola: null,
          qrCodeBase64: null,
          linkPagamento: null,
          expiraEm: null,
          situacaoGateway: consulta.detalhe,
        },
        agora,
      );
    }
    const decisao = decidirConciliacao(
      recarga.status,
      recarga.valor,
      consulta.situacao,
      consulta.valorPago,
    );
    switch (decisao.acao) {
      case 'CREDITAR': {
        const statusAnterior = recarga.status;
        const { saldoDisponivel } = await this.carteira.creditarRecarga({
          organizacaoId: recarga.organizacaoId,
          recargaId: recarga.id,
          valor: recarga.valor,
        });
        recarga.confirmar(decisao.valorPago, consulta.detalhe, agora);
        await this.recargas.salvar(recarga);
        await this.auditar(recarga, 'carteira.recarga_confirmada', {
          valorCentavos: recarga.valor.centavos.toString(),
          statusAnterior,
        });
        this.publicador.publicar(
          new RecargaConfirmadaEvento(
            recarga.id,
            recarga.organizacaoId,
            recarga.usuarioId,
            recarga.valor.centavos,
            saldoDisponivel.centavos,
            agora,
          ),
        );
        const aviso = {
          recargaId: recarga.id,
          organizacaoId: recarga.organizacaoId,
          usuarioId: recarga.usuarioId,
          valor: recarga.valor,
          saldoDisponivel,
          confirmadaEm: agora,
        };
        this.transacao.aposConfirmar(() => this.avisos.recargaConfirmada(aviso));
        return 'CONFIRMADA';
      }
      case 'ANALISE': {
        recarga.colocarEmAnalise(decisao.motivo, consulta.valorPago, consulta.detalhe, agora);
        await this.recargas.salvar(recarga);
        await this.auditar(recarga, 'pagamentos.recarga_em_analise', {
          motivo: decisao.motivo,
          valorCentavos: recarga.valor.centavos.toString(),
          valorPagoCentavos: consulta.valorPago?.centavos.toString() ?? null,
        });
        const aviso = { recargaId: recarga.id, organizacaoId: recarga.organizacaoId };
        this.transacao.aposConfirmar(() => this.avisos.recargaEmAnalise(aviso));
        return 'EM_ANALISE';
      }
      case 'FALHAR':
        recarga.falhar(consulta.detalhe, agora);
        await this.recargas.salvar(recarga);
        return 'FALHOU';
      case 'EXPIRAR':
        recarga.expirar(consulta.detalhe, agora);
        await this.recargas.salvar(recarga);
        return 'EXPIRADA';
      case 'NADA':
        if (semReferencia) await this.recargas.salvar(recarga);
        return 'SEM_MUDANCA';
    }
  }

  private async auditar(
    recarga: Recarga,
    acao: string,
    dados: Record<string, unknown>,
  ): Promise<void> {
    await this.auditoria.registrar({
      acao,
      atorTipo: 'SISTEMA',
      organizacaoId: recarga.organizacaoId,
      recursoTipo: 'recarga',
      recursoId: recarga.id,
      dados,
    });
  }
}
