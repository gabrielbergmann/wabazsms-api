export const MODELOS_EMAIL = [
  'CONFIRMACAO_EMAIL',
  'REDEFINICAO_SENHA',
  'SENHA_ALTERADA',
  'DOIS_FATORES_ALTERADO',
  'CONVITE',
  'RECARGA_CONFIRMADA',
] as const;

export type ModeloEmail = (typeof MODELOS_EMAIL)[number];

export interface EmailRenderizado {
  assunto: string;
  html: string;
  texto: string;
  /** Classificação nas métricas do provedor. */
  tipo: string;
}

/** Parâmetros já decifrados de um e-mail (texto puro; o HTML é escapado aqui). */
export type ParametrosEmail = Readonly<Record<string, string>>;

export class ErroParametroEmail extends Error {
  override readonly name = 'ErroParametroEmail';
}

function obter(parametros: ParametrosEmail, chave: string): string {
  const valor = parametros[chave];
  if (valor === undefined || valor === '') {
    throw new ErroParametroEmail(`parâmetro ausente: ${chave}`);
  }
  return valor;
}

function escapar(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const RODAPE =
  'Se você não reconhece esta ação, troque a sua senha e fale com o suporte do WabazSMS.';

function montar(
  tipo: string,
  assunto: string,
  saudacao: string,
  paragrafos: readonly string[],
  acao?: { rotulo: string; link: string },
): EmailRenderizado {
  const blocosHtml = paragrafos.map((paragrafo) => `<p>${escapar(paragrafo)}</p>`);
  if (acao !== undefined) {
    blocosHtml.push(
      `<p><a href="${escapar(acao.link)}">${escapar(acao.rotulo)}</a></p>`,
      `<p>Se o botão não abrir, copie este endereço no navegador:<br>${escapar(acao.link)}</p>`,
    );
  }
  const html = [
    '<!doctype html><html lang="pt-BR"><body>',
    `<p>${escapar(saudacao)}</p>`,
    ...blocosHtml,
    `<p><small>${escapar(RODAPE)}</small></p>`,
    '</body></html>',
  ].join('');
  const texto = [
    saudacao,
    '',
    ...paragrafos,
    ...(acao === undefined ? [] : ['', `${acao.rotulo}: ${acao.link}`]),
    '',
    RODAPE,
  ].join('\n');
  return { assunto, html, texto, tipo };
}

const DESCRICAO_ACAO_2FA: Readonly<Record<string, string>> = {
  ATIVADA: 'A verificação em duas etapas foi ativada na sua conta.',
  DESATIVADA: 'A verificação em duas etapas foi desativada na sua conta.',
  CODIGOS_GERADOS:
    'Novos códigos de recuperação da verificação em duas etapas foram gerados. Os anteriores deixaram de valer.',
};

const PERFIL_CONVITE: Readonly<Record<string, string>> = {
  ADMIN: 'Admin',
  OPERADOR: 'Operador',
  FINANCEIRO: 'Financeiro',
};

/** Convite para a organização (spec 003): quem recebe pode ainda não ter conta nem nome. */
function renderizarConvite(parametros: ParametrosEmail): EmailRenderizado {
  const organizacao = obter(parametros, 'organizacao');
  const perfil = PERFIL_CONVITE[obter(parametros, 'perfil')];
  if (perfil === undefined) throw new ErroParametroEmail('parâmetro inválido: perfil');
  return montar(
    'convite',
    `Você foi convidado para ${organizacao} no WabazSMS`,
    'Olá.',
    [
      `${obter(parametros, 'convidadoPor')} convidou você para a equipe de ${organizacao} no WabazSMS, com o perfil ${perfil}.`,
      `O convite vale até ${obter(parametros, 'validade')}. Entre com a conta deste e-mail ou crie uma para aceitar.`,
    ],
    { rotulo: 'Ver convite', link: obter(parametros, 'link') },
  );
}

/** Assunto, HTML e texto de cada modelo de e-mail transacional (RF-NOT-01). */
export function renderizarEmail(
  modelo: ModeloEmail,
  parametros: ParametrosEmail,
): EmailRenderizado {
  if (modelo === 'CONVITE') return renderizarConvite(parametros);
  const saudacao = `Olá, ${obter(parametros, 'nome')}.`;
  switch (modelo) {
    case 'CONFIRMACAO_EMAIL':
      return montar(
        'confirmacao_email',
        'Confirme o seu e-mail no WabazSMS',
        saudacao,
        ['Para liberar a sua conta, confirme o seu e-mail. O link vale por 24 horas.'],
        { rotulo: 'Confirmar e-mail', link: obter(parametros, 'link') },
      );
    case 'REDEFINICAO_SENHA':
      return montar(
        'redefinicao_senha',
        'Redefina a sua senha do WabazSMS',
        saudacao,
        [
          'Recebemos um pedido para redefinir a sua senha. O link vale por 30 minutos e só pode ser usado uma vez.',
          'Se não foi você, ignore este e-mail: a senha atual continua valendo.',
        ],
        { rotulo: 'Redefinir senha', link: obter(parametros, 'link') },
      );
    case 'SENHA_ALTERADA':
      return montar('senha_alterada', 'A sua senha do WabazSMS foi alterada', saudacao, [
        'A senha da sua conta foi alterada e todas as sessões abertas foram encerradas.',
      ]);
    case 'DOIS_FATORES_ALTERADO': {
      const descricao = DESCRICAO_ACAO_2FA[obter(parametros, 'acao')];
      if (descricao === undefined) throw new ErroParametroEmail('parâmetro inválido: acao');
      return montar(
        'dois_fatores_alterado',
        'Verificação em duas etapas alterada no WabazSMS',
        saudacao,
        [descricao],
      );
    }
    case 'RECARGA_CONFIRMADA': {
      const valor = obter(parametros, 'valor');
      return montar(
        'recarga_confirmada',
        `Recarga de ${valor} confirmada`,
        saudacao,
        [
          `A recarga Pix de ${valor} para ${obter(parametros, 'organizacao')} foi confirmada em ${obter(parametros, 'confirmadaEm')} (horário de Brasília).`,
          `Saldo disponível agora: ${obter(parametros, 'saldoDisponivel')}.`,
        ],
        { rotulo: 'Ver carteira', link: obter(parametros, 'link') },
      );
    }
  }
}
