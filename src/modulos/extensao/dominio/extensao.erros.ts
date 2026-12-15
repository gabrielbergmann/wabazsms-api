import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Motivo da recusa da troca: só para o log, a resposta é sempre a mesma (RF04). */
export type MotivoAutorizacaoInvalida =
  | 'CODIGO_DESCONHECIDO'
  | 'EXTENSAO_DIFERENTE'
  | 'VERIFICADOR_INCORRETO'
  | 'SEM_PERMISSAO'
  | 'SESSAO_ENCERRADA';

/** Catálogo de erros do módulo extensao (spec 012). Códigos são contrato público. */
export const ExtensaoErros = {
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ACESSO_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização para continuar.',
    }),
  naoReconhecida: (extensaoId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'EXTENSAO_NAO_RECONHECIDA',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'Esta extensão não é reconhecida pelo WabazSMS. Instale a versão oficial e tente de novo.',
      contexto: { extensaoId },
    }),
  autorizacaoInvalida: (motivo: MotivoAutorizacaoInvalida): ErroDominio =>
    new ErroDominio({
      codigo: 'EXTENSAO_AUTORIZACAO_INVALIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Não foi possível conectar a extensão: a autorização venceu ou já foi usada. Conecte de novo pela extensão.',
      contexto: { motivo },
    }),
};
