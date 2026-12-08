import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/**
 * Catálogo de erros da API pública e dos webhooks de saída (spec 009, seção Erros). Os
 * códigos são contrato público: nunca renomeie. A recusa de autenticação nunca diz o motivo
 * (RF06): formato, prefixo, segredo, revogação e criador sem acesso dão o mesmo erro.
 */
export const IntegracoesErros = {
  chaveAusente: (): ErroDominio =>
    new ErroDominio({
      codigo: 'API_CHAVE_AUSENTE',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario:
        'Envie a chave de API no cabeçalho Authorization: Bearer <chave> para usar esta rota.',
    }),
  chaveInvalida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'API_CHAVE_INVALIDA',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario:
        'A chave de API não é válida. Confira a chave ou peça ao Admin da organização uma nova.',
    }),
  ipNaoPermitido: (prefixo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'API_IP_NAO_PERMITIDO',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'Esta chave de API não aceita chamadas deste endereço IP. Peça ao Admin para incluir o IP na chave.',
      contexto: { prefixo },
    }),
  escopoInsuficiente: (escopos: readonly string[]): ErroDominio =>
    new ErroDominio({
      codigo: 'API_ESCOPO_INSUFICIENTE',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'Esta chave de API não tem permissão para esta operação. Use uma chave com o escopo necessário.',
      contexto: { escopos },
    }),
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ACESSO_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização para continuar.',
    }),
  organizacaoBloqueada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'ORGANIZACAO_BLOQUEADA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Esta organização está bloqueada. Fale com o suporte do WabazSMS.',
    }),
  muitasFalhasAutenticacao: (reiniciaEmSegundos: number): ErroDominio =>
    new ErroDominio({
      codigo: 'LIMITE_REQUISICOES_EXCEDIDO',
      tipo: 'LIMITE_EXCEDIDO',
      mensagemUsuario: `Muitas tentativas em pouco tempo. Aguarde ${reiniciaEmSegundos} segundos e tente de novo.`,
      contexto: { politica: 'apiPublicaFalhas', reiniciaEmSegundos },
    }),
  limiteChaves: (maximo: number): ErroDominio =>
    new ErroDominio({
      codigo: 'API_LIMITE_CHAVES',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `A organização já tem ${maximo} chaves de API ativas. Revogue uma chave que não usa mais para criar outra.`,
    }),
  chaveNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'API_CHAVE_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Chave de API não encontrada. Atualize a lista e tente de novo.',
    }),
  ipsInvalidos: (quantidade: number): ErroDominio =>
    new ErroDominio({
      codigo: 'API_IPS_INVALIDOS',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Confira os IPs permitidos: use endereços IPv4 ou IPv6, com ou sem faixa CIDR (ex.: 203.0.113.10 ou 198.51.100.0/24), até 20 itens.',
      contexto: { quantidade },
    }),
  urlNaoPermitida: (motivo: string): ErroDominio =>
    new ErroDominio({
      codigo: 'WEBHOOK_URL_NAO_PERMITIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Use uma URL https pública, sem usuário e senha, com até 2048 caracteres. Endereços locais ou de rede privada não são aceitos.',
      contexto: { motivo },
    }),
  limiteWebhooks: (maximo: number): ErroDominio =>
    new ErroDominio({
      codigo: 'WEBHOOK_LIMITE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `A organização já tem ${maximo} webhooks. Remova um que não usa mais para cadastrar outro.`,
    }),
  webhookNaoEncontrado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'WEBHOOK_NAO_ENCONTRADO',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Webhook não encontrado. Atualize a lista e tente de novo.',
    }),
  entregaNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'WEBHOOK_ENTREGA_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Entrega não encontrada. Atualize a lista e tente de novo.',
    }),
  webhookInativo: (): ErroDominio =>
    new ErroDominio({
      codigo: 'WEBHOOK_INATIVO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario:
        'O webhook está inativo. Reative o webhook para testar ou reenviar entregas.',
    }),
  entregaEmAndamento: (): ErroDominio =>
    new ErroDominio({
      codigo: 'WEBHOOK_ENTREGA_EM_ANDAMENTO',
      tipo: 'CONFLITO',
      mensagemUsuario:
        'Esta entrega ainda está sendo tentada. Aguarde o resultado antes de reenviar.',
    }),
};
