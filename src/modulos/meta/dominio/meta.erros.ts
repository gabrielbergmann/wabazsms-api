import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Catálogo `META_*` da spec 007 (códigos estáveis: contrato com o app). */
export const MetaErros = {
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização antes de gerenciar as contas da Meta.',
    }),
  integracaoDesativada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_INTEGRACAO_DESATIVADA',
      tipo: 'INDISPONIVEL',
      mensagemUsuario:
        'A integração com a Meta não está ativa nesta plataforma. Fale com o suporte.',
    }),
  /** Webhook da Meta com a integração desativada (RF02): 404, como rota inexistente. */
  webhookDesativado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_INTEGRACAO_DESATIVADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Recurso não encontrado.',
    }),
  codigoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_CODIGO_INVALIDO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'A Meta não aceitou a conexão: o código venceu ou já foi usado. Abra a conexão com a Meta de novo.',
    }),
  conexaoExpirada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_CONEXAO_EXPIRADA',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'A conexão com a Meta expirou ou começou em outra conta ou organização. Clique em Conectar conta Meta de novo.',
    }),
  permissaoNaoConcedida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_PERMISSAO_NAO_CONCEDIDA',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'A Meta não liberou o acesso às BMs e às contas do WhatsApp. Conecte de novo e aceite todas as permissões.',
    }),
  nenhumaBm: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_NENHUMA_BM',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Nenhuma BM foi marcada na Meta. Conecte de novo e marque pelo menos uma.',
    }),
  bmsDemais: (limite: number): ErroDominio =>
    new ErroDominio({
      codigo: 'META_BMS_DEMAIS',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `Você marcou BMs demais. Conecte de novo e marque até ${String(limite)}.`,
      contexto: { limite },
    }),
  bmNaoEncontrada: (bmId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_BM_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'BM não encontrada. Confira se a organização ativa é a certa.',
      contexto: { bmId },
    }),
  wabaNaoEncontrada: (wabaId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_WABA_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario:
        'Conta do WhatsApp não encontrada. Confira se a organização ativa é a certa.',
      contexto: { wabaId },
    }),
  ativacaoNaoEncontrada: (ativacaoId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_ATIVACAO_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Ativação não encontrada. Confira se a organização ativa é a certa.',
      contexto: { ativacaoId },
    }),
  bmExigeReautorizacao: (bmId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_BM_EXIGE_REAUTORIZACAO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'A Meta pediu uma nova autorização desta BM. Um Admin precisa reconectá-la antes de ativar números.',
      contexto: { bmId },
    }),
  wabaIndisponivel: (wabaId: string, motivo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_WABA_INDISPONIVEL',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `Esta conta do WhatsApp não aceita novos números agora: ${motivo}. Escolha outra conta.`,
      contexto: { wabaId },
    }),
  bmLimiteNumeros: (bmId: string, limite: number): ErroDominio =>
    new ErroDominio({
      codigo: 'META_BM_LIMITE_NUMEROS',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `Esta BM já chegou ao limite de ${String(limite)} números da Meta. Verifique a empresa na Meta ou escolha outra BM.`,
      contexto: { bmId, limite },
    }),
  nomeExibicaoInvalido: (motivo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_NOME_EXIBICAO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: `Nome de exibição inválido: ${motivo}.`,
    }),
  bmComAtivacaoEmAndamento: (bmId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_BM_COM_ATIVACAO_EM_ANDAMENTO',
      tipo: 'CONFLITO',
      mensagemUsuario:
        'Esta BM tem número sendo ativado agora. Espere a ativação terminar para desconectar.',
      contexto: { bmId },
    }),
  pinIndisponivel: (ativacaoId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_PIN_INDISPONIVEL',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Esta ativação não tem PIN: o número ainda não chegou à etapa de registro.',
      contexto: { ativacaoId },
    }),
  indisponivel: (operacao: string): ErroDominio =>
    new ErroDominio({
      codigo: 'META_INDISPONIVEL',
      tipo: 'INDISPONIVEL',
      mensagemUsuario: 'A Meta não respondeu agora. Tente de novo em alguns minutos.',
      contexto: { operacao },
    }),
  assinaturaWebhookInvalida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_WEBHOOK_ASSINATURA_INVALIDA',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'Assinatura inválida.',
    }),
  verificacaoWebhookInvalida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'META_WEBHOOK_VERIFICACAO_INVALIDA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Token de verificação inválido.',
    }),
};
