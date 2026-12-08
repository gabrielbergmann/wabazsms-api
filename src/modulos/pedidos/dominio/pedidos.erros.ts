import type { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Catálogo `PEDIDO_*` da spec 006 (códigos estáveis: contrato com o app e integradores). */
export const PedidosErros = {
  nivelIndisponivel: (nivel: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_NIVEL_INDISPONIVEL',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Este nível está indisponível no momento. Escolha outro nível.',
      contexto: { nivel },
    }),
  semNumeroDisponivel: (nivel: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_SEM_NUMERO_DISPONIVEL',
      tipo: 'INDISPONIVEL',
      mensagemUsuario:
        'Não há números disponíveis neste nível agora. Tente de novo em alguns minutos ou escolha outro nível.',
      contexto: { nivel },
    }),
  limiteEmAndamento: (limite: number): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_LIMITE_EM_ANDAMENTO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `Você já tem ${String(limite)} pedidos aguardando código. Espere algum terminar para comprar outro.`,
      contexto: { limite },
    }),
  naoEncontrado: (pedidoId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Pedido não encontrado. Confira se a organização ativa é a certa.',
      contexto: { pedidoId },
    }),
  cancelamentoNaoPermitido: (status: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_CANCELAMENTO_NAO_PERMITIDO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Só dá para cancelar um pedido que ainda aguarda o código.',
      contexto: { status },
    }),
  cancelamentoAntesDoTempo: (cancelavelApos: Date): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_CANCELAMENTO_ANTES_DO_TEMPO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'O fornecedor ainda não permite cancelar este número. Tente de novo em alguns instantes.',
      extensoes: { cancelavelApos: cancelavelApos.toISOString() },
    }),
  codigoJaRecebido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_CODIGO_JA_RECEBIDO',
      tipo: 'CONFLITO',
      mensagemUsuario:
        'O código já chegou, então o pedido não pode mais ser cancelado. Veja o código no pedido.',
    }),
  novoSmsIndisponivel: (motivo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_NOVO_SMS_INDISPONIVEL',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'Não é possível pedir um novo SMS para este número agora. Espere um minuto ou confira se a janela ainda está aberta.',
      contexto: { motivo },
    }),
  estornoNaoPermitido: (status: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_ESTORNO_NAO_PERMITIDO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Este pedido não tem valor cobrado para estornar.',
      contexto: { status },
    }),
  /** Spec 010 (ADR-004): o valor passa do que ainda pode ser estornado. */
  estornoAcimaDoEstornavel: (maximo: Dinheiro): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_ESTORNO_ACIMA_DO_ESTORNAVEL',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `O estorno não pode passar de ${maximo.formatar()}, o valor ainda estornável do pedido.`,
      contexto: { maximoEstornavelCentavos: maximo.centavos.toString() },
    }),
  precoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_PRECO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'O preço do nível deve ficar entre R$ 1,00 e R$ 1.000,00.',
    }),
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PEDIDO_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização antes de ver ou comprar números.',
    }),
};
