import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ErroGatewayPix, PagamentosErros } from '../../dominio/pagamentos.erros';
import { Recarga } from '../../dominio/recarga.entidade';
import { OPCOES_PAGAMENTOS, type OpcoesPagamentos } from '../opcoes-pagamentos';
import { CARTEIRA_PORTA, type CarteiraPorta } from '../portas/carteira.porta';
import { FILA_CONCILIACAO, type FilaConciliacaoPorta } from '../portas/fila-conciliacao.porta';
import { GATEWAY_PIX, type GatewayPixPorta } from '../portas/gateway-pix.porta';
import { RECARGA_REPOSITORIO, type RecargaRepositorio } from '../portas/recarga.repositorio';
import { USUARIOS_PAGAMENTOS, type UsuariosPagamentosPorta } from '../portas/usuarios.porta';

/** Descrição da cobrança no gateway (spec 004, fluxo 2). */
export const DESCRICAO_COBRANCA = 'Recarga WabazSMS';
/** Order em `processing` sem dados do Pix: nova tentativa em 5 s (ADR-008). */
export const ATRASO_RECUPERACAO_MS = 5000;

export interface EntradaCriarRecarga {
  organizacaoId: string;
  usuarioId: string;
  valor: Dinheiro;
  ip?: string;
  rastreio?: string;
}

/**
 * RF19 e RF20 (ADR-008): grava a recarga `PENDENTE` numa transação curta, cria a cobrança
 * fora da transação (a mesma chave de idempotência recupera a order) e guarda os dados do
 * Pix. Falha do gateway: `FALHOU` e 502 com mensagem genérica (o detalhe fica no log).
 */
@Injectable()
export class CriarRecargaCasoDeUso {
  constructor(
    @Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio,
    @Inject(GATEWAY_PIX) private readonly gateway: GatewayPixPorta,
    @Inject(CARTEIRA_PORTA) private readonly carteira: CarteiraPorta,
    @Inject(USUARIOS_PAGAMENTOS) private readonly usuarios: UsuariosPagamentosPorta,
    @Inject(FILA_CONCILIACAO) private readonly fila: FilaConciliacaoPorta,
    @Inject(OPCOES_PAGAMENTOS) private readonly opcoes: OpcoesPagamentos,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaCriarRecarga): Promise<Recarga> {
    const recarga = Recarga.criar({
      id: this.geradorId.gerar(),
      organizacaoId: entrada.organizacaoId,
      usuarioId: entrada.usuarioId,
      valor: entrada.valor,
      adaptador: this.opcoes.adaptador,
      agora: this.relogio.agora(),
    });
    if (!(await this.carteira.termosAceitos(entrada.usuarioId))) {
      throw PagamentosErros.termosNaoAceitos();
    }
    const emailPagador = await this.usuarios.emailDe(entrada.usuarioId);

    await this.transacao.emTransacao(async () => {
      await this.recargas.inserir(recarga);
      await this.auditoria.registrar({
        acao: 'pagamentos.recarga_criada',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'recarga',
        recursoId: recarga.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: {
          valorCentavos: entrada.valor.centavos.toString(),
          adaptador: recarga.adaptador,
        },
      });
    });

    try {
      const cobranca = await this.gateway.criarCobranca({
        recargaId: recarga.id,
        valor: recarga.valor,
        emailPagador,
        descricao: DESCRICAO_COBRANCA,
      });
      if (cobranca.situacao === 'FALHOU') {
        throw new ErroGatewayPix('criar', false, `cobranca recusada: ${cobranca.situacaoGateway}`);
      }
      recarga.registrarCobranca(cobranca, this.relogio.agora());
    } catch (erro) {
      if (!(erro instanceof ErroGatewayPix)) throw erro;
      recarga.falhar(null, this.relogio.agora());
      await this.recargas.salvar(recarga);
      throw PagamentosErros.cobrancaIndisponivel({
        recargaId: recarga.id,
        temporario: erro.temporario,
        detalhe: erro.detalhe,
      });
    }
    await this.recargas.salvar(recarga);
    if (!recarga.temDadosPix) {
      await this.fila.recuperarCobranca(recarga.id, ATRASO_RECUPERACAO_MS);
    }
    return recarga;
  }
}
