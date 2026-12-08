import { ErroDominio } from '../../dominio/erro-dominio';

export const IdempotenciaErros = {
  chaveAusente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDEMPOTENCIA_CHAVE_AUSENTE',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Esta operação exige o cabeçalho Idempotency-Key com um UUID. Gere um UUID e envie de novo.',
    }),
  chaveInvalida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDEMPOTENCIA_CHAVE_INVALIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'O cabeçalho Idempotency-Key precisa ser um UUID. Corrija e envie de novo.',
    }),
  corpoDiferente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDEMPOTENCIA_CORPO_DIFERENTE',
      tipo: 'CONFLITO',
      mensagemUsuario:
        'Esta Idempotency-Key já foi usada em outra operação. Use uma chave nova para uma operação diferente.',
    }),
  emProcessamento: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDEMPOTENCIA_EM_PROCESSAMENTO',
      tipo: 'CONFLITO',
      mensagemUsuario:
        'Esta operação ainda está sendo processada. Aguarde alguns segundos e consulte o resultado.',
    }),
  semOrganizacao: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDEMPOTENCIA_SEM_ORGANIZACAO',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'Entre na sua conta para fazer esta operação.',
    }),
  /** Parâmetro de escopo da rota ausente ou fora do formato UUID (spec 010, ADR-005). */
  escopoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDEMPOTENCIA_ESCOPO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'O identificador da organização no endereço é inválido. Confira e envie de novo.',
    }),
};
