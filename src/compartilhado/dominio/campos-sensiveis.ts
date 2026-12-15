/**
 * Nomes de campo que nunca podem aparecer em log ou auditoria (RNF-10, skill logs-erros).
 * `codigo` entra porque pode carregar o código de verificação recebido; o código de erro
 * vai no log como `codigoErro`.
 */
export const CAMPOS_SENSIVEIS: readonly string[] = [
  'senha',
  'novaSenha',
  'senhaAtual',
  'hashSenha',
  'token',
  'accessToken',
  'refreshToken',
  'chave',
  'chaveApi',
  'apiKey',
  'api_key',
  'segredo',
  'segredoTotp',
  'authorization',
  'cookie',
  'cpf',
  'cnpj',
  'documento',
  'codigo',
  'codigoRecebido',
  'codigoRecuperacao',
  'textoSms',
  'pin',
  // Spec 002 (identidade e acesso).
  'senhaHash',
  'hashToken',
  'tokenTurnstile',
  'segredoBase32',
  'segredoCifrado',
  'otpauthUri',
  'codigosRecuperacao',
  'codeVerifier',
  'nonce',
  'parametrosSensiveis',
  'link',
  // Spec 004 (carteira e Pix, RNF07): Pix Copia e Cola, QR Code, e-mail do pagador e assinatura.
  'copiaECola',
  'qrCodeBase64',
  'qr_code',
  'qr_code_base64',
  'linkPagamento',
  'ticket_url',
  'emailPagador',
  'payer',
  'x-signature',
  // Spec 007 (Meta, RNF04): token do negócio, prova do app secret e assinatura do webhook.
  'access_token',
  'appsecret_proof',
  'client_secret',
  'tokenCifrado',
  'pinCifrado',
  'x-hub-signature-256',
  // Spec 009 (API pública e webhooks, RNF06): hash da chave de API e assinatura de saída.
  'hashSegredo',
  'x-wabazsms-assinatura',
  // Spec 012 (extensão de navegador, RNF02): verificador do PKCE e endereço com o código.
  'verificador',
  'enderecoRetorno',
];

export const TEXTO_REDIGIDO = '[REDIGIDO]';

const SENSIVEIS = new Set(CAMPOS_SENSIVEIS.map((campo) => campo.toLowerCase()));

/** Copia o valor trocando, em qualquer profundidade, o conteúdo de campos sensíveis. */
export function redigirCamposSensiveis(valor: unknown): unknown {
  if (Array.isArray(valor)) {
    return valor.map((item) => redigirCamposSensiveis(item));
  }
  if (valor !== null && typeof valor === 'object' && !(valor instanceof Date)) {
    const copia: Record<string, unknown> = {};
    for (const [campo, conteudo] of Object.entries(valor)) {
      copia[campo] = SENSIVEIS.has(campo.toLowerCase())
        ? TEXTO_REDIGIDO
        : redigirCamposSensiveis(conteudo);
    }
    return copia;
  }
  return valor;
}
