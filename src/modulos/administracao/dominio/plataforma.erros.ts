import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import type { Dinheiro } from '../../../compartilhado/dominio/dinheiro';

/** Catálogo de erros da administração da plataforma (spec 010). Códigos são contrato público. */
export const PlataformaErros = {
  motivoObrigatorio: (minimo: number, maximo: number): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_MOTIVO_OBRIGATORIO',
      tipo: 'VALIDACAO',
      mensagemUsuario: `Informe o motivo com ${minimo} a ${maximo} caracteres.`,
    }),
  ajusteInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_AJUSTE_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Informe o valor do ajuste em centavos, diferente de zero (positivo credita, negativo debita).',
    }),
  ajusteAcimaDoLimite: (maximo: Dinheiro): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `O ajuste passa do limite de ${maximo.formatar()}. Faça mais de um lançamento.`,
      contexto: { maximoCentavos: maximo.centavos.toString() },
      extensoes: { maximoCentavos: maximo.centavosComoNumero() },
    }),
  /** O ajuste deixaria o saldo disponível negativo (RF26, mesmo código da 004). */
  saldoInsuficiente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'O débito deixaria o saldo disponível da organização negativo.',
    }),
  estornoInvalido: (maximoEstornavel: Dinheiro): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_ESTORNO_INVALIDO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: maximoEstornavel.ehZero()
        ? 'Este pedido não tem valor a estornar.'
        : `O estorno passa do valor cobrado. O máximo estornável é ${maximoEstornavel.formatar()}.`,
      contexto: { maximoEstornavelCentavos: maximoEstornavel.centavos.toString() },
      extensoes: { maximoEstornavelCentavos: maximoEstornavel.centavosComoNumero() },
    }),
  periodoInvalido: (maximoDias: number): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_PERIODO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: `Use um período válido, com o início antes do fim e até ${maximoDias} dias.`,
    }),
  cotacaoInvalida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_COTACAO_INVALIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Informe a cotação entre 1,0000 e 20,0000, com até 4 casas, e uma data de referência que não esteja no futuro.',
    }),
  precoInvalido: (minimo: Dinheiro, maximo: Dinheiro): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_PRECO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: `O preço deve ficar entre ${minimo.formatar()} e ${maximo.formatar()}.`,
    }),
  organizacaoNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Organização não encontrada.',
    }),
  usuarioNaoEncontrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_USUARIO_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Usuário não encontrado.',
    }),
  pedidoNaoEncontrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_PEDIDO_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Pedido não encontrado nesta organização.',
    }),
  provedorNaoEncontrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_PROVEDOR_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Provedor não encontrado.',
    }),
  landingNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_LANDING_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Landing não encontrada.',
    }),
};
