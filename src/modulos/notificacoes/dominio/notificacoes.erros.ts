import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Erros das notificações no app (spec 003). Códigos são contrato público. */
export const NotificacoesErros = {
  naoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'NOTIFICACAO_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Notificação não encontrada.',
    }),
};
