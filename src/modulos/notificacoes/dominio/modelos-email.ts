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

const AVISO_AUTOMATICO = 'Este é um e-mail automático do WabazSMS. Não responda a esta mensagem.';
const EMPRESA = 'Cronn Tecnologia Ltda';

/** Identidade visual do e-mail. Sem `logoUrl`, o cabeçalho mostra só o nome do produto. */
export interface MarcaEmail {
  /** Endereço absoluto do PNG do símbolo (clientes de e-mail não exibem SVG). */
  logoUrl?: string;
}

/** Cores do app e da landing (tokens `--cor-*`), repetidas aqui porque e-mail só aceita estilo inline. */
const COR = {
  fundo: '#f5f5f3',
  superficie: '#ffffff',
  borda: '#e8e7e3',
  texto: '#171716',
  texto2: '#55554f',
  texto3: '#8b8a84',
  destaque: '#0f7a52',
  destaqueTexto: '#0b5a3c',
} as const;

const FONTE = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

interface ConteudoEmail {
  assunto: string;
  saudacao: string;
  paragrafos: readonly string[];
  acao?: { rotulo: string; link: string } | undefined;
}

function cabecalhoHtml(marca: MarcaEmail): string {
  const nome = `<span style="font-family:${FONTE};font-size:18px;line-height:28px;font-weight:800;letter-spacing:-0.02em;color:${COR.texto};">WabazSMS</span>`;
  if (marca.logoUrl === undefined) return nome;
  // `alt` vazio: o nome do produto já está ao lado, em texto (imagem bloqueada não some com ele).
  return [
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
    `<td style="padding-right:10px;vertical-align:middle;"><img src="${escapar(marca.logoUrl)}" width="28" height="28" alt="" style="display:block;border:0;outline:none;width:28px;height:28px;"></td>`,
    `<td style="vertical-align:middle;">${nome}</td>`,
    '</tr></table>',
  ].join('');
}

function botaoHtml(acao: { rotulo: string; link: string }): string {
  const link = escapar(acao.link);
  return [
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr>',
    `<td style="border-radius:8px;background-color:${COR.destaque};">`,
    `<a href="${link}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONTE};font-size:15px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${escapar(acao.rotulo)}</a>`,
    '</td></tr></table>',
    `<p style="margin:0 0 8px;font-family:${FONTE};font-size:13px;line-height:20px;color:${COR.texto2};">Se o botão não abrir, copie este endereço no navegador:</p>`,
    `<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:20px;word-break:break-all;"><a href="${link}" target="_blank" style="color:${COR.destaqueTexto};text-decoration:underline;">${link}</a></p>`,
  ].join('');
}

/** Layout único dos e-mails: tabelas e estilo inline, que todo cliente de e-mail respeita. */
function layoutHtml(conteudo: ConteudoEmail, marca: MarcaEmail): string {
  const paragrafos = conteudo.paragrafos.map(
    (paragrafo) =>
      `<p style="margin:0 0 16px;font-family:${FONTE};font-size:15px;line-height:24px;color:${COR.texto};">${escapar(paragrafo)}</p>`,
  );
  const previa = conteudo.paragrafos[0] ?? conteudo.assunto;
  return [
    '<!doctype html><html lang="pt-BR"><head>',
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">',
    `<title>${escapar(conteudo.assunto)}</title>`,
    '</head>',
    `<body style="margin:0;padding:0;background-color:${COR.fundo};">`,
    // Prévia na lista da caixa de entrada; invisível no corpo.
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapar(previa)}</div>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COR.fundo};"><tr>`,
    '<td align="center" style="padding:32px 16px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">',
    `<tr><td style="padding:0 4px 20px;">${cabecalhoHtml(marca)}</td></tr>`,
    `<tr><td style="background-color:${COR.superficie};border:1px solid ${COR.borda};border-radius:12px;padding:32px;">`,
    `<p style="margin:0 0 16px;font-family:${FONTE};font-size:17px;line-height:26px;font-weight:600;color:${COR.texto};">${escapar(conteudo.saudacao)}</p>`,
    ...paragrafos,
    ...(conteudo.acao === undefined ? [] : [botaoHtml(conteudo.acao)]),
    `<p style="margin:24px 0 0;padding-top:20px;border-top:1px solid ${COR.borda};font-family:${FONTE};font-size:13px;line-height:20px;color:${COR.texto2};">${escapar(RODAPE)}</p>`,
    '</td></tr>',
    `<tr><td align="center" style="padding:20px 4px 0;font-family:${FONTE};font-size:12px;line-height:18px;color:${COR.texto3};">${escapar(AVISO_AUTOMATICO)}<br>${escapar(EMPRESA)}</td></tr>`,
    '</table></td></tr></table>',
    '</body></html>',
  ].join('');
}

function montar(
  marca: MarcaEmail,
  tipo: string,
  assunto: string,
  saudacao: string,
  paragrafos: readonly string[],
  acao?: { rotulo: string; link: string },
): EmailRenderizado {
  const html = layoutHtml({ assunto, saudacao, paragrafos, acao }, marca);
  const texto = [
    saudacao,
    '',
    ...paragrafos,
    ...(acao === undefined ? [] : ['', `${acao.rotulo}: ${acao.link}`]),
    '',
    RODAPE,
    '',
    '--',
    AVISO_AUTOMATICO,
    EMPRESA,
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
function renderizarConvite(parametros: ParametrosEmail, marca: MarcaEmail): EmailRenderizado {
  const organizacao = obter(parametros, 'organizacao');
  const perfil = PERFIL_CONVITE[obter(parametros, 'perfil')];
  if (perfil === undefined) throw new ErroParametroEmail('parâmetro inválido: perfil');
  return montar(
    marca,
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
  marca: MarcaEmail = {},
): EmailRenderizado {
  if (modelo === 'CONVITE') return renderizarConvite(parametros, marca);
  const saudacao = `Olá, ${obter(parametros, 'nome')}.`;
  switch (modelo) {
    case 'CONFIRMACAO_EMAIL':
      return montar(
        marca,
        'confirmacao_email',
        'Confirme o seu e-mail no WabazSMS',
        saudacao,
        ['Para liberar a sua conta, confirme o seu e-mail. O link vale por 24 horas.'],
        { rotulo: 'Confirmar e-mail', link: obter(parametros, 'link') },
      );
    case 'REDEFINICAO_SENHA':
      return montar(
        marca,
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
      return montar(marca, 'senha_alterada', 'A sua senha do WabazSMS foi alterada', saudacao, [
        'A senha da sua conta foi alterada e todas as sessões abertas foram encerradas.',
      ]);
    case 'DOIS_FATORES_ALTERADO': {
      const descricao = DESCRICAO_ACAO_2FA[obter(parametros, 'acao')];
      if (descricao === undefined) throw new ErroParametroEmail('parâmetro inválido: acao');
      return montar(
        marca,
        'dois_fatores_alterado',
        'Verificação em duas etapas alterada no WabazSMS',
        saudacao,
        [descricao],
      );
    }
    case 'RECARGA_CONFIRMADA': {
      const valor = obter(parametros, 'valor');
      return montar(
        marca,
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
