import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Catálogo de erros do módulo provedores (spec 005). Códigos são contrato: não renomeie. */
export const ProvedoresErros = {
  semNumeroDisponivel: (contexto: Record<string, unknown> = {}): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_SEM_NUMERO_DISPONIVEL',
      tipo: 'INDISPONIVEL',
      mensagemUsuario:
        'Não há números disponíveis neste nível agora. Tente de novo em alguns minutos ou escolha outro nível.',
      contexto,
    }),

  provedorNaoEncontrado: (codigo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_PROVEDOR_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Provedor não encontrado. Confira o identificador e tente de novo.',
      contexto: { provedor: codigo },
    }),

  configuracaoInvalida: (campos: readonly string[]): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_CONFIGURACAO_INVALIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario: `A configuração do provedor está inválida. Confira: ${campos.join(', ') || 'configuração'}.`,
      contexto: { campos },
    }),

  credencialAusente: (codigo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_CREDENCIAL_AUSENTE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'Cadastre a credencial e a configuração obrigatória do provedor antes de ativá-lo.',
      contexto: { provedor: codigo },
    }),

  simuladoEmProducao: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_SIMULADO_EM_PRODUCAO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'O provedor simulado só pode ser usado no ambiente local.',
    }),

  cotacaoInvalida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_COTACAO_INVALIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Informe a cotação com ponto decimal e até 6 casas, entre 1 e 20 (ex.: 5.4321), e uma data válida.',
    }),

  webhookAssinaturaInvalida: (motivo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_WEBHOOK_ASSINATURA_INVALIDA',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'Assinatura do webhook inválida.',
      contexto: { motivo },
    }),

  webhookTokenInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_WEBHOOK_TOKEN_INVALIDO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'O endereço pedido não existe.',
    }),

  tentativaNaoEncontrada: (tentativaId: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_TENTATIVA_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Tentativa não encontrada.',
      contexto: { tentativaId },
    }),

  novoSmsIndisponivel: (motivo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_NOVO_SMS_INDISPONIVEL',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Não é possível pedir um novo SMS para este número agora.',
      contexto: { motivo },
    }),

  integracaoIndisponivel: (contexto: Record<string, unknown>): ErroDominio =>
    new ErroDominio({
      codigo: 'PROVEDORES_INTEGRACAO_INDISPONIVEL',
      tipo: 'INTEGRACAO',
      mensagemUsuario:
        'O fornecedor do número não respondeu como esperado. Tente de novo em instantes.',
      contexto,
    }),
};
