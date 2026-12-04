import { Inject, Injectable } from '@nestjs/common';
import { BuscarUsuariosPorIdsCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import { CriarNotificacaoCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import { EnfileirarEmailCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/enfileirar-email.caso-de-uso';
import { ObterOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-organizacao.caso-de-uso';
import type {
  AvisosRecargaPorta,
  RecargaConfirmadaAviso,
} from '../../aplicacao/portas/avisos-recarga.porta';
import { formatarDataHoraSaoPaulo } from '../../../../compartilhado/dominio/fuso-sao-paulo';

export const OPCOES_AVISOS_RECARGA = Symbol('OPCOES_AVISOS_RECARGA');

export interface OpcoesAvisosRecarga {
  appUrl: string;
}

/**
 * Notificações e e-mail da recarga (RF24, RF26) com os casos de uso de `notificacoes`,
 * `identidade` e `organizacoes`. Roda depois do commit da conciliação.
 */
@Injectable()
export class AvisosRecargaAdaptador implements AvisosRecargaPorta {
  constructor(
    private readonly criarNotificacao: CriarNotificacaoCasoDeUso,
    private readonly enfileirarEmail: EnfileirarEmailCasoDeUso,
    private readonly buscarUsuarios: BuscarUsuariosPorIdsCasoDeUso,
    private readonly obterOrganizacao: ObterOrganizacaoCasoDeUso,
    @Inject(OPCOES_AVISOS_RECARGA) private readonly opcoes: OpcoesAvisosRecarga,
  ) {}

  async recargaConfirmada(aviso: RecargaConfirmadaAviso): Promise<void> {
    const valor = aviso.valor.formatar();
    const saldo = aviso.saldoDisponivel.formatar();
    await this.criarNotificacao.executar({
      organizacaoId: aviso.organizacaoId,
      tipo: 'carteira.recarga_confirmada',
      titulo: 'Recarga confirmada',
      mensagem: `Recarga de ${valor} confirmada. Saldo disponível: ${saldo}.`,
      link: '/carteira',
      referencia: { tipo: 'recarga', id: aviso.recargaId },
      destinatarios: { permissao: 'carteira:recarregar' },
    });
    const [usuario] = await this.buscarUsuarios.executar({ ids: [aviso.usuarioId] });
    if (usuario === undefined) return;
    const organizacao = await this.obterOrganizacao.executar({
      organizacaoId: aviso.organizacaoId,
    });
    await this.enfileirarEmail.executar({
      modelo: 'RECARGA_CONFIRMADA',
      para: usuario.email,
      idAssunto: aviso.recargaId,
      parametros: {
        nome: usuario.nome,
        valor,
        organizacao: organizacao.nome,
        confirmadaEm: formatarDataHoraSaoPaulo(aviso.confirmadaEm),
        saldoDisponivel: saldo,
        link: new URL('/carteira', this.opcoes.appUrl).toString(),
      },
    });
  }

  async recargaEmAnalise(aviso: { recargaId: string; organizacaoId: string }): Promise<void> {
    await this.criarNotificacao.executar({
      organizacaoId: null,
      tipo: 'pagamentos.recarga_em_analise',
      titulo: 'Recarga em análise',
      mensagem: 'Uma recarga precisa de conferência manual.',
      link: `/admin/recargas/${aviso.recargaId}`,
      referencia: { tipo: 'recarga', id: aviso.recargaId },
      destinatarios: { perfilPlataforma: 'SUPER_ADMIN' },
    });
  }
}
