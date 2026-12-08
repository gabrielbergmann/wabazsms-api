import { ErroDominio, ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';

/** Catálogo de erros do módulo identidade (spec 002). Códigos são contrato público. */
export const IdentidadeErros = {
  naoAutenticado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_NAO_AUTENTICADO',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'Sua sessão terminou. Entre de novo para continuar.',
    }),
  credenciaisInvalidas: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_CREDENCIAIS_INVALIDAS',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'E-mail ou senha incorretos. Confira e tente de novo.',
    }),
  loginBloqueadoTemporariamente: (minutos: number): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_LOGIN_BLOQUEADO_TEMPORARIAMENTE',
      tipo: 'LIMITE_EXCEDIDO',
      mensagemUsuario: `Muitas tentativas de entrar nesta conta. Aguarde ${minutos} minutos ou redefina a senha.`,
    }),
  usuarioBloqueado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_USUARIO_BLOQUEADO',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Esta conta está bloqueada. Fale com o suporte do WabazSMS.',
    }),
  roboNaoConfirmado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_ROBO_NAO_CONFIRMADO',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Não conseguimos confirmar que você não é um robô. Tente de novo.',
    }),
  emailJaCadastrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_EMAIL_JA_CADASTRADO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Já existe uma conta com este e-mail. Entre ou redefina a senha.',
    }),
  tokenInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_TOKEN_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'Este link é inválido ou venceu. Peça um novo e tente de novo.',
    }),
  emailJaConfirmado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_EMAIL_JA_CONFIRMADO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Seu e-mail já está confirmado.',
    }),
  emailNaoConfirmado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_EMAIL_NAO_CONFIRMADO',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'Confirme o seu e-mail para continuar. Procure a mensagem do WabazSMS na sua caixa de entrada.',
    }),
  cadastroIncompleto: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_CADASTRO_INCOMPLETO',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Informe o seu CPF ou CNPJ para completar o cadastro e continuar.',
    }),
  cadastroJaCompleto: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_CADASTRO_JA_COMPLETO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Seu cadastro já está completo.',
    }),
  desafioInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_DESAFIO_INVALIDO',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'A verificação em duas etapas expirou. Entre de novo com e-mail e senha.',
    }),
  codigoDoisFatoresInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_CODIGO_2FA_INVALIDO',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'Código incorreto. Confira o aplicativo autenticador e tente de novo.',
    }),
  segundoFatorJaAtivo: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_SEGUNDO_FATOR_JA_ATIVO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'A verificação em duas etapas já está ativa nesta conta.',
    }),
  segundoFatorInativo: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_SEGUNDO_FATOR_INATIVO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'A verificação em duas etapas não está ativa nesta conta.',
    }),
  segundoFatorSemConfiguracao: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_SEGUNDO_FATOR_SEM_CONFIGURACAO',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Comece a configuração da verificação em duas etapas antes de ativá-la.',
    }),
  sessaoNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_SESSAO_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Esta sessão não existe mais. Atualize a lista.',
    }),
  limiteReenvio: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_LIMITE_REENVIO',
      tipo: 'LIMITE_EXCEDIDO',
      mensagemUsuario:
        'Você já pediu vários e-mails de confirmação nesta hora. Aguarde um pouco e confira também a caixa de spam.',
    }),
  /** Spec 010 (RF18): a plataforma não bloqueia o próprio autor nem outro perfil de plataforma. */
  usuarioProtegido: (motivo: 'PROPRIO_AUTOR' | 'PERFIL_PLATAFORMA'): ErroDominio =>
    new ErroDominio({
      codigo: 'PLATAFORMA_USUARIO_PROTEGIDO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'Não é possível bloquear a própria conta nem a de outra pessoa da equipe do WabazSMS.',
      contexto: { motivo },
    }),
  usuarioNaoEncontrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'IDENTIDADE_USUARIO_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Usuário não encontrado.',
    }),
  senhaCurta: (minimo: number): ErroValidacao =>
    new ErroValidacao([
      { campo: 'senha', mensagem: `A senha precisa ter pelo menos ${minimo} caracteres.` },
    ]),
  senhaLonga: (maximo: number): ErroValidacao =>
    new ErroValidacao([
      { campo: 'senha', mensagem: `A senha pode ter no máximo ${maximo} caracteres.` },
    ]),
  senhaIgualEmail: (): ErroValidacao =>
    new ErroValidacao([{ campo: 'senha', mensagem: 'A senha não pode ser igual ao seu e-mail.' }]),
  emailInvalido: (): ErroValidacao =>
    new ErroValidacao([{ campo: 'email', mensagem: 'Confira o e-mail informado.' }]),
};
