import type { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Erro de programação: o livro-caixa ficaria com saldo negativo (a `CHECK` do banco também barra). */
export class ErroInvarianteCarteira extends Error {
  override readonly name = 'ErroInvarianteCarteira';
}

/** Catálogo `CARTEIRA_*` da spec 004 (códigos estáveis: contrato com o app e integradores). */
export const CarteiraErros = {
  saldoInsuficiente: (falta: Dinheiro): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `Saldo insuficiente. Recarregue pelo menos ${falta.formatar()} para continuar.`,
      contexto: { faltaCentavos: falta.centavos.toString() },
      extensoes: { faltaCentavos: falta.centavosComoNumero() },
    }),
  referenciaEmUso: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_REFERENCIA_EM_USO',
      tipo: 'CONFLITO',
      mensagemUsuario:
        'Esta operação já foi registrada com outro valor. Atualize a página para ver a situação atual.',
    }),
  reservaInexistente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_RESERVA_INEXISTENTE',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Não há valor reservado ou cobrado para esta operação.',
    }),
  reservaJaCapturada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_RESERVA_JA_CAPTURADA',
      tipo: 'CONFLITO',
      mensagemUsuario: 'O valor reservado já foi cobrado e não pode ser liberado.',
    }),
  reservaJaLiberada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_RESERVA_JA_LIBERADA',
      tipo: 'CONFLITO',
      mensagemUsuario: 'O valor reservado já foi liberado e não pode ser cobrado.',
    }),
  estornoAcimaDoCapturado: (capturado: Dinheiro): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_ESTORNO_ACIMA_DO_CAPTURADO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `O estorno não pode passar do valor cobrado (${capturado.formatar()}).`,
    }),
  estornoJaRealizado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_ESTORNO_JA_REALIZADO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Esta operação já foi estornada.',
    }),
  ajusteSaldoNegativo: (disponivel: Dinheiro): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_AJUSTE_SALDO_NEGATIVO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `O ajuste deixaria o saldo negativo. O saldo disponível é ${disponivel.formatar()}.`,
    }),
  valorInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_VALOR_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'Informe um valor diferente de zero, em centavos inteiros.',
    }),
  motivoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_MOTIVO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'Informe o motivo com 5 a 500 caracteres.',
    }),
  termosNaoAceitos: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_TERMOS_NAO_ACEITOS',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Leia e aceite os Termos de Uso da carteira antes de recarregar.',
    }),
  termosVersaoDesatualizada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_TERMOS_VERSAO_DESATUALIZADA',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'Os Termos de Uso foram atualizados. Atualize a página, leia a versão nova e aceite de novo.',
    }),
  periodoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_PERIODO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Escolha um período válido: a data inicial antes da final e no máximo 366 dias.',
    }),
  exportacaoGrandeDemais: (maximo: number): ErroDominio =>
    new ErroDominio({
      codigo: 'CARTEIRA_EXPORTACAO_GRANDE_DEMAIS',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `O extrato tem mais de ${maximo.toLocaleString('pt-BR')} lançamentos. Escolha um período menor e exporte de novo.`,
    }),
  /** Mesmo código da guarda de permissão (spec 003): sessão sem organização ativa. */
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ACESSO_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização para continuar.',
    }),
};
