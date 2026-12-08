import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Catálogo de erros de acesso e de organizações (spec 003). Códigos são contrato público. */
export const OrganizacoesErros = {
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ACESSO_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização para continuar.',
    }),
  acessoNegado: (contexto: Record<string, unknown> = {}): ErroDominio =>
    new ErroDominio({
      codigo: 'ACESSO_NEGADO',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'O seu perfil não permite esta ação. Fale com o Admin da organização.',
      contexto,
    }),
  /** Rota `/v1/plataforma` sem perfil de plataforma (spec 010, RF02). */
  plataformaAcessoNegado: (contexto: Record<string, unknown> = {}): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_ACESSO_NEGADO',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Esta área é só da equipe do WabazSMS.',
      contexto,
    }),
  /** Perfil de plataforma sem a permissão de escrita, ex.: Suporte (spec 010, RF03). */
  plataformaSomenteLeitura: (contexto: Record<string, unknown> = {}): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_SOMENTE_LEITURA',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'O seu perfil só pode consultar. Peça a um Super Admin para fazer esta ação.',
      contexto,
    }),
  segundoFatorObrigatorio: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ACESSO_SEGUNDO_FATOR_OBRIGATORIO',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'Ative a verificação em duas etapas e entre de novo com ela para fazer esta ação.',
    }),
  organizacaoBloqueada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_BLOQUEADA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Esta organização está bloqueada. Fale com o suporte do WabazSMS.',
    }),
  organizacaoNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Organização não encontrada.',
    }),
  membroNaoEncontrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_MEMBRO_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Membro não encontrado nesta organização.',
    }),
  membroJaAtivo: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_MEMBRO_JA_ATIVO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Este membro já está ativo.',
    }),
  membroJaDesativado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_MEMBRO_JA_DESATIVADO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Este membro já está desativado.',
    }),
  semAdminAtivo: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_SEM_ADMIN_ATIVO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'A organização precisa de pelo menos um Admin ativo. Promova outra pessoa a Admin antes.',
    }),
  conviteNaoEncontrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_CONVITE_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Convite não encontrado nesta organização.',
    }),
  conviteInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_CONVITE_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Este convite não vale mais. Peça um novo convite a quem administra a organização.',
    }),
  conviteJaMembro: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_CONVITE_JA_MEMBRO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Este e-mail já é de um membro da organização.',
    }),
  convitePendenteExistente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_CONVITE_PENDENTE_EXISTENTE',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Já existe um convite pendente para este e-mail. Reenvie o convite.',
    }),
  conviteNaoPendente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_CONVITE_NAO_PENDENTE',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Este convite não está mais pendente.',
    }),
  conviteReenvioMuitoCedo: (segundos: number): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_CONVITE_REENVIO_MUITO_CEDO',
      tipo: 'LIMITE_EXCEDIDO',
      mensagemUsuario: `O convite acabou de ser enviado. Aguarde ${segundos} segundos para reenviar.`,
    }),
  conviteEmailDivergente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'Este convite foi enviado para outro e-mail. Entre com a conta do e-mail convidado.',
    }),
  limiteConvites: (maximo: number): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_LIMITE_CONVITES',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `A organização já tem ${maximo} convites pendentes. Cancele algum antes de convidar.`,
    }),
};
