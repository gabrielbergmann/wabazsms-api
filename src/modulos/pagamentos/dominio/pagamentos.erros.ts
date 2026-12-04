import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Catálogo de erros da recarga Pix (spec 004). Códigos `CARTEIRA_*` seguem o contrato da spec. */
export const PagamentosErros = {
  recargaForaDoLimite: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_RECARGA_FORA_DO_LIMITE',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'Escolha um valor de recarga entre R$ 10,00 e R$ 2.000,00.',
    }),
  termosNaoAceitos: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_TERMOS_NAO_ACEITOS',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Leia e aceite os Termos de Uso da carteira antes de recarregar.',
    }),
  cobrancaIndisponivel: (contexto: Record<string, unknown> = {}): ErroDominio =>
    new ErroDominio({
      codigo: 'PAGAMENTO_COBRANCA_INDISPONIVEL',
      tipo: 'INTEGRACAO',
      mensagemUsuario:
        'Não conseguimos gerar o Pix agora. Tente de novo em alguns minutos; nada foi cobrado.',
      contexto,
    }),
  recargaNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PAGAMENTO_RECARGA_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Recarga não encontrada. Confira a lista de recargas.',
    }),
  simulacaoIndisponivel: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PAGAMENTO_SIMULACAO_INDISPONIVEL',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'A simulação de pagamento só existe no ambiente local.',
    }),
  recargaNaoPendente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PAGAMENTO_RECARGA_NAO_PENDENTE',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Esta recarga não está aguardando pagamento.',
    }),
  webhookAssinaturaInvalida: (motivo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PAGAMENTO_WEBHOOK_ASSINATURA_INVALIDA',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'Assinatura da notificação inválida.',
      contexto: { motivo },
    }),
  /** Mesmo código da guarda de permissão (spec 003): sessão sem organização ativa. */
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ACESSO_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização para continuar.',
    }),
};

/**
 * Falha numa chamada ao gateway Pix, já traduzida pelo adaptador (o corpo e o token ficam só
 * no log). `temporario`: 5xx, 429 ou tempo esgotado; o job repete. Definitivo: 4xx ou order
 * de outra aplicação.
 */
export class ErroGatewayPix extends Error {
  override readonly name = 'ErroGatewayPix';

  constructor(
    readonly operacao: 'criar' | 'consultar',
    readonly temporario: boolean,
    readonly detalhe: string,
  ) {
    super(`gateway Pix ${operacao}: ${detalhe}`);
  }
}
