import { type CampoInvalido, ErroDominio } from '../../../compartilhado/dominio/erro-dominio';

/** Erros do módulo landings (spec 008, seção Erros). Códigos são contrato público. */
export const LandingErros = {
  naoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Não encontramos esta landing. Confira a lista e tente de novo.',
    }),
  slugInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_SLUG_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Use de 3 a 40 letras minúsculas, números ou hífen no endereço, sem hífen no início ou no fim.',
      erros: [{ campo: 'slug', mensagem: 'Endereço fora do padrão.' }],
    }),
  slugIndisponivel: (reservado = false): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_SLUG_INDISPONIVEL',
      tipo: 'CONFLITO',
      mensagemUsuario: reservado
        ? 'Este endereço é reservado. Escolha outro.'
        : 'Este endereço já está em uso. Escolha outro.',
    }),
  slugNaoEditavel: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_SLUG_NAO_EDITAVEL',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'O endereço não pode mudar depois da primeira publicação.',
    }),
  edicaoNaoPermitida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_EDICAO_NAO_PERMITIDA',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Esta landing foi retirada do ar ou apagada e não pode mais ser alterada.',
    }),
  limiteOrganizacao: (maximo: number): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_LIMITE_ORGANIZACAO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `A organização já tem ${maximo} landings. Exclua uma que não usa mais para criar outra.`,
      extensoes: { maximo },
    }),
  incompleta: (erros: readonly CampoInvalido[]): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_INCOMPLETA',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Preencha os campos indicados antes de publicar.',
      contexto: { campos: erros.map((erro) => erro.campo) },
      erros,
    }),
  prazoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_PRAZO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'Escolha um prazo de 24, 48 ou 72 horas.',
      erros: [{ campo: 'prazoHoras', mensagem: 'Use 24, 48 ou 72.' }],
    }),
  precoIndisponivel: (prazoHoras: number): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_PRECO_INDISPONIVEL',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `O prazo de ${prazoHoras} horas está indisponível no momento. Escolha outro prazo.`,
      extensoes: { prazoHoras },
    }),
  precoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_PRECO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'O preço da landing deve ficar entre R$ 1,00 e R$ 1.000,00.',
      erros: [{ campo: 'precoCentavos', mensagem: 'Use de 100 a 100000 centavos.' }],
    }),
  avisoNaoConfirmado: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_AVISO_NAO_CONFIRMADO',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Confirme que entendeu que a landing não garante a aprovação da empresa pela Meta.',
      erros: [{ campo: 'cienteSemGarantia', mensagem: 'Confirme o aviso para publicar.' }],
    }),
  jaPublicada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_JA_PUBLICADA',
      tipo: 'CONFLITO',
      mensagemUsuario: 'Esta landing já foi publicada. Para manter no ar, renove o prazo.',
    }),
  renovacaoNaoPermitida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_RENOVACAO_NAO_PERMITIDA',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: 'Só é possível renovar uma landing publicada ou vencida há pouco tempo.',
    }),
  renovacaoForaDoPrazo: (janelaDias: number): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_RENOVACAO_FORA_DO_PRAZO',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `A renovação só é possível até ${janelaDias} dias depois do vencimento. Crie uma landing nova.`,
      extensoes: { janelaDias },
    }),
  naoPodeExcluir: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_NAO_PODE_EXCLUIR',
      tipo: 'CONFLITO',
      mensagemUsuario:
        'Só é possível excluir uma landing em rascunho ou vencida. Espere o vencimento para excluir.',
    }),
  imagemTipoInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_IMAGEM_TIPO_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'A imagem precisa ser JPEG, PNG ou WebP. Envie outro arquivo.',
    }),
  imagemGrandeDemais: (maximoBytes: number): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_IMAGEM_GRANDE_DEMAIS',
      tipo: 'VALIDACAO',
      mensagemUsuario: `A imagem passa de ${megabytes(maximoBytes)} MB. Reduza o arquivo e envie de novo.`,
      extensoes: { maximoBytes },
    }),
  imagemDimensoesInvalidas: (maximoPixels: number): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_IMAGEM_DIMENSOES_INVALIDAS',
      tipo: 'VALIDACAO',
      mensagemUsuario: `A imagem pode ter no máximo ${maximoPixels} × ${maximoPixels} pixels. Reduza e envie de novo.`,
      extensoes: { maximoPixels },
    }),
  imagemCorrompida: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_IMAGEM_CORROMPIDA',
      tipo: 'VALIDACAO',
      mensagemUsuario:
        'Não conseguimos abrir esta imagem. Salve o arquivo de novo e envie outra vez.',
    }),
  imagemLimite: (maximo: number): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_IMAGEM_LIMITE',
      tipo: 'REGRA_NEGOCIO',
      mensagemUsuario: `A galeria aceita até ${maximo} imagens. Remova uma para enviar outra.`,
      extensoes: { maximo },
    }),
  imagemNaoEncontrada: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_IMAGEM_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'Não encontramos esta imagem na landing. Atualize a página e tente de novo.',
    }),
  armazenamentoIndisponivel: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_ARMAZENAMENTO_INDISPONIVEL',
      tipo: 'INDISPONIVEL',
      mensagemUsuario: 'Não conseguimos guardar a imagem agora. Tente de novo em alguns minutos.',
    }),
  semOrganizacaoAtiva: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_SEM_ORGANIZACAO_ATIVA',
      tipo: 'PROIBIDO',
      mensagemUsuario: 'Escolha uma organização antes de criar ou ver landings.',
    }),
  motivoRetiradaInvalido: (): ErroDominio =>
    new ErroDominio({
      codigo: 'LANDING_MOTIVO_RETIRADA_INVALIDO',
      tipo: 'VALIDACAO',
      mensagemUsuario: 'Informe o motivo da retirada, com 3 a 500 caracteres.',
      erros: [{ campo: 'motivo', mensagem: 'Use de 3 a 500 caracteres.' }],
    }),
};

function megabytes(bytes: number): string {
  const valor = bytes / 1_048_576;
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(1).replace('.', ',');
}
