import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ErroGatewayPix } from '../../dominio/pagamentos.erros';
import { GATEWAY_PIX, type GatewayPixPorta } from '../portas/gateway-pix.porta';
import { RECARGA_REPOSITORIO, type RecargaRepositorio } from '../portas/recarga.repositorio';
import { USUARIOS_PAGAMENTOS, type UsuariosPagamentosPorta } from '../portas/usuarios.porta';
import { DESCRICAO_COBRANCA } from './criar-recarga.caso-de-uso';

export type ResultadoRecuperacao = 'RECUPERADA' | 'IGNORADA';

/**
 * ADR-008: recarga `PENDENTE` sem dados do Pix (order em `processing` ou criação que não
 * respondeu). Chama `criarCobranca` de novo com a mesma chave de idempotência (o gateway
 * devolve a mesma order) e grava o que vier. Sem Copia e Cola ainda: erro temporário para o
 * BullMQ repetir.
 */
@Injectable()
export class RecuperarCobrancaCasoDeUso {
  constructor(
    @Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio,
    @Inject(GATEWAY_PIX) private readonly gateway: GatewayPixPorta,
    @Inject(USUARIOS_PAGAMENTOS) private readonly usuarios: UsuariosPagamentosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: { recargaId: string }): Promise<ResultadoRecuperacao> {
    const recarga = await this.recargas.buscarPorId(entrada.recargaId);
    if (recarga?.status !== 'PENDENTE' || recarga.temDadosPix) return 'IGNORADA';
    const cobranca = await this.gateway.criarCobranca({
      recargaId: recarga.id,
      valor: recarga.valor,
      emailPagador: await this.usuarios.emailDe(recarga.usuarioId),
      descricao: DESCRICAO_COBRANCA,
    });
    const atualizada = await this.transacao.emTransacao(async () => {
      const bloqueada = await this.recargas.bloquearPorId(recarga.id);
      if (bloqueada?.status !== 'PENDENTE') return null;
      bloqueada.registrarCobranca(cobranca, this.relogio.agora());
      await this.recargas.salvar(bloqueada);
      return bloqueada;
    });
    if (atualizada === null) return 'IGNORADA';
    if (!atualizada.temDadosPix)
      throw new ErroGatewayPix('criar', true, 'cobranca sem dados do Pix');
    return 'RECUPERADA';
  }
}
