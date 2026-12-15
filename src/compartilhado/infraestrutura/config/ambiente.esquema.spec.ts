import { describe, expect, it } from '@jest/globals';
import { randomBytes } from 'node:crypto';
import {
  CHAVE_MESTRA_LOCAL,
  ErroConfiguracao,
  TURNSTILE_SECRET_TESTE,
  validarAmbiente,
} from './ambiente.esquema';

const producaoValida = (): Record<string, string> => ({
  NODE_ENV: 'production',
  API_URL: 'https://api.sms.cronn.dev',
  APP_URL: 'https://app.sms.cronn.dev',
  BANCO_URL: 'postgresql://usuario:senha@banco:5432/wabazsms',
  REDIS_URL: 'redis://redis:6379',
  CHAVE_MESTRA: randomBytes(32).toString('base64'),
  EMAIL_ADAPTADOR: 'ses',
  EMAIL_REMETENTE: 'WabazSMS <nao-responda@sms.cronn.dev>',
  SES_REGIAO: 'us-east-1',
  S3_ENDPOINT: 'https://s3.exemplo.dev',
  S3_ACCESS_KEY_ID: 'id',
  S3_SECRET_ACCESS_KEY: 'segredo',
  S3_BUCKET: 'wabazsms',
  TURNSTILE_SECRET_KEY: '0x4AAAAAAA-segredo-de-producao',
  TURNSTILE_HOSTNAMES_PERMITIDOS: 'app.sms.cronn.dev, App2.sms.cronn.dev',
  COTACAO_DOLAR_INICIAL: '5.430000',
  COTACAO_DOLAR_INICIAL_DATA: '2026-12-02',
  PAGAMENTOS_ADAPTADOR: 'mercado-pago',
  MERCADO_PAGO_API_URL: 'https://mercado-pago.exemplo.dev',
  MERCADO_PAGO_ACCESS_TOKEN: 'token-de-exemplo',
  MERCADO_PAGO_WEBHOOK_SEGREDO: 'segredo-de-exemplo',
  MERCADO_PAGO_APLICACAO_ID: '1234567890',
  TERMOS_VERSAO_ATUAL: '2026-12-03',
  TERMOS_URL: 'https://wabazsms.exemplo.dev/termos',
  LANDING_DOMINIO_BASE: 'lp.cronn.dev',
});

function nomesComErro(variaveis: Record<string, string>): readonly string[] {
  try {
    validarAmbiente(variaveis);
  } catch (erro) {
    if (erro instanceof ErroConfiguracao) {
      return erro.variaveis;
    }
    throw erro;
  }
  return [];
}

describe('validarAmbiente', () => {
  it('sobe localmente sem nenhuma variavel, com os padroes do compose', () => {
    const ambiente = validarAmbiente({});
    expect(ambiente.NODE_ENV).toBe('development');
    expect(ambiente.PORTA).toBe(3333);
    expect(ambiente.BANCO_URL).toContain('localhost:54329');
    expect(ambiente.CHAVE_MESTRA).toBe(CHAVE_MESTRA_LOCAL);
    expect(ambiente.LOG_LEGIVEL).toBe(false);
    expect(ambiente.S3_FORCAR_CAMINHO).toBe(true);
  });

  it('usa os padroes de convites, SSE e notificacoes da spec 003 e recusa zero', () => {
    const ambiente = validarAmbiente({});
    expect(ambiente.CONVITE_VALIDADE_SEGUNDOS).toBe(604800);
    expect(ambiente.CONVITE_REENVIO_INTERVALO_SEGUNDOS).toBe(60);
    expect(ambiente.CONVITES_PENDENTES_MAXIMO).toBe(50);
    expect(ambiente.SSE_HEARTBEAT_SEGUNDOS).toBe(25);
    expect(ambiente.NOTIFICACOES_RETENCAO_DIAS).toBe(90);
    expect(() => validarAmbiente({ SSE_HEARTBEAT_SEGUNDOS: '0' })).toThrow(
      'SSE_HEARTBEAT_SEGUNDOS',
    );
  });

  it('le os ids da extensao separados por virgula e recusa id malformado (spec 012)', () => {
    const id = 'abcdefghijklmnopabcdefghijklmnop';
    const outro = 'ponmlkjihgfedcbaponmlkjihgfedcba';
    expect(validarAmbiente({}).EXTENSAO_IDS).toEqual([]);
    expect(validarAmbiente({ EXTENSAO_IDS: '' }).EXTENSAO_IDS).toEqual([]);
    expect(validarAmbiente({ EXTENSAO_IDS: ` ${id}, ${outro} ,` }).EXTENSAO_IDS).toEqual([
      id,
      outro,
    ]);
    expect(validarAmbiente({}).LIMITE_EXTENSAO_POR_MINUTO).toBe(60);
    for (const invalido of ['abc', id.toUpperCase(), '*', `${id};${outro}`]) {
      expect(nomesComErro({ EXTENSAO_IDS: invalido })).toContain('EXTENSAO_IDS');
    }
  });

  it('trata variavel vazia como ausente', () => {
    expect(validarAmbiente({ PORTA: '' }).PORTA).toBe(3333);
  });

  it('exige a cotacao inicial do dolar em producao e recusa formato errado (spec 005)', () => {
    const semCotacao = Object.fromEntries(
      Object.entries(producaoValida()).filter(([nome]) => nome !== 'COTACAO_DOLAR_INICIAL'),
    );
    expect(nomesComErro(semCotacao)).toEqual(['COTACAO_DOLAR_INICIAL']);
    expect(nomesComErro({ ...producaoValida(), COTACAO_DOLAR_INICIAL: '5,43' })).toEqual([
      'COTACAO_DOLAR_INICIAL',
    ]);
    expect(nomesComErro({ ...producaoValida(), COTACAO_DOLAR_INICIAL: '0.5' })).toEqual([
      'COTACAO_DOLAR_INICIAL',
    ]);
    expect(validarAmbiente({}).PROVEDORES_SALDO_ALERTA_CENTAVOS).toBe(10000n);
  });

  it('aceita producao com todas as obrigatorias', () => {
    const ambiente = validarAmbiente(producaoValida());
    expect(ambiente.NODE_ENV).toBe('production');
    expect(ambiente.LOG_NIVEL).toBe('info');
  });

  it('recusa producao sem as variaveis obrigatorias, citando so os nomes', () => {
    const nomes = nomesComErro({ NODE_ENV: 'production' });
    expect(nomes).toEqual(
      expect.arrayContaining(['BANCO_URL', 'REDIS_URL', 'CHAVE_MESTRA', 'EMAIL_ADAPTADOR']),
    );
  });

  it('recusa producao com a chave mestra local, smtp sem autenticacao ou log legivel', () => {
    expect(nomesComErro({ ...producaoValida(), CHAVE_MESTRA: CHAVE_MESTRA_LOCAL })).toEqual([
      'CHAVE_MESTRA',
    ]);
    expect(
      nomesComErro({
        ...producaoValida(),
        EMAIL_ADAPTADOR: 'smtp',
        SMTP_HOST: 'smtp',
        SMTP_PORTA: '25',
      }),
    ).toEqual(['SMTP_SENHA', 'SMTP_USUARIO']);
    expect(nomesComErro({ ...producaoValida(), LOG_LEGIVEL: 'true' })).toEqual(['LOG_LEGIVEL']);
  });

  it('aceita producao com smtp autenticado (ADR-001.26)', () => {
    expect(
      nomesComErro({
        ...producaoValida(),
        EMAIL_ADAPTADOR: 'smtp',
        SMTP_HOST: 'email-smtp.us-east-1.amazonaws.com',
        SMTP_PORTA: '587',
        SMTP_USUARIO: 'usuario-smtp',
        SMTP_SENHA: 'senha-smtp',
      }),
    ).toEqual([]);
  });

  it('a mensagem do erro nao contem valores', () => {
    const segredo = 'postgresql-invalida-com-segredo';
    expect(() => validarAmbiente({ BANCO_URL: segredo })).toThrow(/BANCO_URL/);
    expect(() => validarAmbiente({ BANCO_URL: segredo })).not.toThrow(segredo);
  });

  it('exige regiao quando o e-mail usa SES e chave mestra de 32 bytes', () => {
    expect(nomesComErro({ EMAIL_ADAPTADOR: 'ses' })).toEqual(['SES_REGIAO']);
    expect(nomesComErro({ CHAVE_MESTRA: Buffer.from('curta').toString('base64') })).toEqual([
      'CHAVE_MESTRA',
    ]);
    expect(
      nomesComErro({ ...producaoValida(), EMAIL_ADAPTADOR: 'smtp', LOG_LEGIVEL: 'false' }),
    ).toEqual(['SMTP_HOST', 'SMTP_PORTA', 'SMTP_SENHA', 'SMTP_USUARIO']);
  });

  it('usa a secret de teste do Turnstile e desliga o hostname so no local', () => {
    const local = validarAmbiente({});
    expect(local.TURNSTILE_SECRET_KEY).toBe(TURNSTILE_SECRET_TESTE);
    expect(local.TURNSTILE_VERIFICAR_HOSTNAME).toBe(false);
    expect(local.TURNSTILE_HOSTNAMES_PERMITIDOS).toEqual([]);
    expect(local.SESSAO_DURACAO_SEGUNDOS).toBe(604800);
    expect(local.GOOGLE_OAUTH_CLIENT_ID).toBeUndefined();

    const producao = validarAmbiente(producaoValida());
    expect(producao.TURNSTILE_VERIFICAR_HOSTNAME).toBe(true);
    expect(producao.TURNSTILE_HOSTNAMES_PERMITIDOS).toEqual([
      'app.sms.cronn.dev',
      'app2.sms.cronn.dev',
    ]);
  });

  it('recusa producao com Turnstile de teste, sem hostname ou com Google por http', () => {
    for (const secret of [
      TURNSTILE_SECRET_TESTE,
      '2x0000000000000000000000000000000AA',
      '3x0000000000000000000000000000000FF',
    ]) {
      expect(nomesComErro({ ...producaoValida(), TURNSTILE_SECRET_KEY: secret })).toEqual([
        'TURNSTILE_SECRET_KEY',
      ]);
    }
    expect(nomesComErro({ ...producaoValida(), TURNSTILE_VERIFICAR_HOSTNAME: 'false' })).toEqual([
      'TURNSTILE_VERIFICAR_HOSTNAME',
    ]);
    expect(nomesComErro({ ...producaoValida(), TURNSTILE_HOSTNAMES_PERMITIDOS: ' , ' })).toEqual([
      'TURNSTILE_HOSTNAMES_PERMITIDOS',
    ]);
    expect(
      nomesComErro({ ...producaoValida(), GOOGLE_OAUTH_EMISSOR_URL: 'http://localhost:9999' }),
    ).toEqual(['GOOGLE_OAUTH_EMISSOR_URL']);
  });

  it('exige as tres credenciais do Google juntas, ou nenhuma', () => {
    expect(nomesComErro({ GOOGLE_OAUTH_CLIENT_ID: 'cliente' })).toEqual(['GOOGLE_OAUTH_CLIENT_ID']);
    const completo = validarAmbiente({
      GOOGLE_OAUTH_CLIENT_ID: 'cliente',
      GOOGLE_OAUTH_CLIENT_SECRET: 'segredo',
      GOOGLE_OAUTH_REDIRECT_URI: 'http://localhost:3333/v1/autenticacao/google/retorno',
    });
    expect(completo.GOOGLE_OAUTH_CLIENT_ID).toBe('cliente');
  });

  it('spec 004: Pix simulado e Termos de exemplo so no local, com os padroes da spec', () => {
    const local = validarAmbiente({});
    expect(local.PAGAMENTOS_ADAPTADOR).toBe('simulado');
    expect(local.MERCADO_PAGO_PIX_EXPIRACAO).toBe('PT30M');
    expect(local.MERCADO_PAGO_WEBHOOK_TOLERANCIA_SEGUNDOS).toBe(300);
    expect(local.MERCADO_PAGO_TIMEOUT_MS).toBe(10000);
    expect(local.PAGAMENTOS_VARREDURA_INTERVALO_SEGUNDOS).toBe(120);
    expect(local.CARTEIRA_EXPORTACAO_MAXIMO_LINHAS).toBe(50000);
    expect(local.MERCADO_PAGO_ACCESS_TOKEN).toBeUndefined();
    const semTermos = Object.fromEntries(
      Object.entries(producaoValida()).filter(([nome]) => !nome.startsWith('TERMOS_')),
    );
    expect(nomesComErro(semTermos)).toEqual(['TERMOS_URL', 'TERMOS_VERSAO_ATUAL']);
  });

  it('RF31: producao recusa o Pix simulado', () => {
    expect(nomesComErro({ ...producaoValida(), PAGAMENTOS_ADAPTADOR: 'simulado' })).toEqual([
      'PAGAMENTOS_ADAPTADOR',
    ]);
  });

  it('spec 004: com o Mercado Pago, URL e credenciais sao obrigatorias', () => {
    const semCredenciais = Object.fromEntries(
      Object.entries(producaoValida()).filter(
        ([nome]) => !nome.startsWith('MERCADO_PAGO_') || nome === 'MERCADO_PAGO_PIX_EXPIRACAO',
      ),
    );
    expect(nomesComErro(semCredenciais)).toEqual([
      'MERCADO_PAGO_ACCESS_TOKEN',
      'MERCADO_PAGO_API_URL',
      'MERCADO_PAGO_APLICACAO_ID',
      'MERCADO_PAGO_WEBHOOK_SEGREDO',
    ]);
    expect(nomesComErro({ PAGAMENTOS_ADAPTADOR: 'mercado-pago' })).toHaveLength(4);
  });

  it('spec 004: prazo do Pix entre 30 minutos e 30 dias', () => {
    expect(validarAmbiente({ MERCADO_PAGO_PIX_EXPIRACAO: 'P30D' }).MERCADO_PAGO_PIX_EXPIRACAO).toBe(
      'P30D',
    );
    for (const prazo of ['PT29M', 'P31D', '30M']) {
      expect(nomesComErro({ MERCADO_PAGO_PIX_EXPIRACAO: prazo })).toEqual([
        'MERCADO_PAGO_PIX_EXPIRACAO',
      ]);
    }
  });

  it('spec 007: Meta desativada por padrao, com os padroes da spec', () => {
    const local = validarAmbiente({});
    expect(local.META_APP_ID).toBeUndefined();
    expect(local.META_GRAPH_VERSAO).toBe('v27.0');
    expect(local.META_GRAPH_URL_BASE).toBe('https://graph.facebook.com');
    expect(local.META_EMBEDDED_SIGNUP_VERSAO).toBe('v4');
    expect(local.META_HTTP_TEMPO_LIMITE_MS).toBe(10000);
    expect(local.META_SINCRONIZACAO_INTERVALO_MS).toBe(21600000);
    expect(local.META_ATIVACAO_TENTATIVAS).toBe(5);
    expect(local.LIMITE_META_POR_MINUTO).toBe(10);
  });

  it('spec 007 (RF01): as tres credenciais da Meta juntas, com o token do webhook', () => {
    const credenciais = {
      META_APP_ID: '1234567890',
      META_APP_SECRET: 'segredo-do-app',
      META_CONFIG_ID: '9876543210',
    };
    expect(nomesComErro({ META_APP_ID: '1234567890' })).toEqual(['META_APP_ID']);
    expect(nomesComErro({ META_APP_SECRET: 'segredo', META_CONFIG_ID: '1' })).toEqual([
      'META_APP_ID',
    ]);
    expect(nomesComErro(credenciais)).toEqual(['META_WEBHOOK_TOKEN_VERIFICACAO']);
    const completo = validarAmbiente({
      ...credenciais,
      META_WEBHOOK_TOKEN_VERIFICACAO: 'token-de-verificacao-16',
    });
    expect(completo.META_APP_ID).toBe('1234567890');
  });

  it('spec 007: formato das variaveis da Meta e https em producao', () => {
    expect(nomesComErro({ META_APP_ID: 'abc' })).toContain('META_APP_ID');
    expect(nomesComErro({ META_GRAPH_VERSAO: '27' })).toEqual(['META_GRAPH_VERSAO']);
    expect(nomesComErro({ META_EMBEDDED_SIGNUP_VERSAO: 'v3' })).toEqual([
      'META_EMBEDDED_SIGNUP_VERSAO',
    ]);
    expect(nomesComErro({ META_WEBHOOK_TOKEN_VERIFICACAO: 'curto' })).toEqual([
      'META_WEBHOOK_TOKEN_VERIFICACAO',
    ]);
    expect(nomesComErro({ META_GRAPH_URL_BASE: 'http://localhost:9999' })).toEqual([]);
    expect(
      nomesComErro({ ...producaoValida(), META_GRAPH_URL_BASE: 'http://localhost:9999' }),
    ).toEqual(['META_GRAPH_URL_BASE']);
  });

  it('spec 008: padroes das landings, com o dominio local em lp.localhost', () => {
    const local = validarAmbiente({});
    expect(local.LANDING_DOMINIO_BASE).toBe('lp.localhost');
    expect(local.LANDING_URL_PROTOCOLO).toBe('http');
    expect(local.LANDING_URL_PORTA).toBe(3333);
    expect(local.LANDING_PREVIA_VALIDADE_SEGUNDOS).toBe(1800);
    expect(local.LANDING_AVISO_ANTECEDENCIA_MS).toBe(21_600_000);
    expect(local.LANDING_RENOVACAO_JANELA_DIAS).toBe(7);
    expect(local.LANDING_RETENCAO_DIAS).toBe(30);
    expect(local.LANDING_VARREDURA_MS).toBe(300_000);
    expect(local.LANDING_MAXIMO_POR_ORGANIZACAO).toBe(20);
    expect(local.LIMITE_LANDING_IMAGENS_POR_MINUTO).toBe(30);
    expect(local.LIMITE_LANDING_PUBLICA_POR_MINUTO).toBe(120);
    expect(local.IMAGEM_TAMANHO_MAXIMO_BYTES).toBe(5_242_880);
    expect(local.IMAGEM_DIMENSAO_MAXIMA_PIXELS).toBe(4000);
    expect(validarAmbiente({ LANDING_DOMINIO_BASE: 'LP.Exemplo.dev' }).LANDING_DOMINIO_BASE).toBe(
      'lp.exemplo.dev',
    );

    const producao = validarAmbiente(producaoValida());
    expect(producao.LANDING_URL_PROTOCOLO).toBe('https');
    expect(producao.LANDING_URL_PORTA).toBeUndefined();
  });

  it('spec 008: dominio das landings obrigatorio em producao, valido e isolado do app', () => {
    const semDominio = Object.fromEntries(
      Object.entries(producaoValida()).filter(([nome]) => nome !== 'LANDING_DOMINIO_BASE'),
    );
    expect(nomesComErro(semDominio)).toEqual(['LANDING_DOMINIO_BASE']);
    expect(nomesComErro({ LANDING_DOMINIO_BASE: 'localhost' })).toEqual(['LANDING_DOMINIO_BASE']);
    expect(nomesComErro({ LANDING_DOMINIO_BASE: 'lp_x.localhost' })).toEqual([
      'LANDING_DOMINIO_BASE',
    ]);
    expect(nomesComErro({ ...producaoValida(), LANDING_DOMINIO_BASE: 'sms.cronn.dev' })).toEqual([
      'LANDING_DOMINIO_BASE',
    ]);
    expect(
      nomesComErro({ ...producaoValida(), LANDING_DOMINIO_BASE: 'app.sms.cronn.dev' }),
    ).toEqual(['LANDING_DOMINIO_BASE']);
    expect(nomesComErro({ ...producaoValida(), LANDING_URL_PROTOCOLO: 'http' })).toEqual([
      'LANDING_URL_PROTOCOLO',
    ]);
    expect(nomesComErro({ LANDING_URL_PROTOCOLO: 'ftp' })).toEqual(['LANDING_URL_PROTOCOLO']);
    expect(nomesComErro({ IMAGEM_TAMANHO_MAXIMO_BYTES: '0' })).toEqual([
      'IMAGEM_TAMANHO_MAXIMO_BYTES',
    ]);
  });
  it('spec 009: padroes da API publica e dos webhooks, com rede privada so fora de producao', () => {
    const local = validarAmbiente({});
    expect(local.API_CHAVES_MAXIMO_POR_ORGANIZACAO).toBe(20);
    expect(local.LIMITE_API_PUBLICA_FALHAS_POR_MINUTO).toBe(30);
    expect(local.WEBHOOKS_MAXIMO_POR_ORGANIZACAO).toBe(10);
    expect(local.WEBHOOKS_TEMPO_LIMITE_MS).toBe(10_000);
    expect(local.WEBHOOKS_TENTATIVAS).toBe(8);
    expect(local.WEBHOOKS_ATRASO_INICIAL_MS).toBe(30_000);
    expect(local.WEBHOOKS_FALHAS_PARA_DESATIVAR).toBe(10);
    expect(local.WEBHOOKS_RETENCAO_DIAS).toBe(30);
    expect(local.WEBHOOKS_CONCORRENCIA).toBe(10);
    expect(local.WEBHOOKS_PERMITIR_REDE_PRIVADA).toBe(false);
    expect(
      validarAmbiente({ WEBHOOKS_PERMITIR_REDE_PRIVADA: 'true' }).WEBHOOKS_PERMITIR_REDE_PRIVADA,
    ).toBe(true);

    expect(validarAmbiente(producaoValida()).WEBHOOKS_PERMITIR_REDE_PRIVADA).toBe(false);
    expect(nomesComErro({ ...producaoValida(), WEBHOOKS_PERMITIR_REDE_PRIVADA: 'true' })).toEqual([
      'WEBHOOKS_PERMITIR_REDE_PRIVADA',
    ]);
    expect(nomesComErro({ WEBHOOKS_TENTATIVAS: '0' })).toEqual(['WEBHOOKS_TENTATIVAS']);
    expect(nomesComErro({ WEBHOOKS_PERMITIR_REDE_PRIVADA: 'talvez' })).toEqual([
      'WEBHOOKS_PERMITIR_REDE_PRIVADA',
    ]);
  });

  it('spec 010: limite da plataforma por usuario e teto do ajuste manual', () => {
    const local = validarAmbiente({});
    expect(local.LIMITE_PLATAFORMA_POR_MINUTO).toBe(60);
    expect(local.PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS).toBe(1_000_000n);
    expect(validarAmbiente(producaoValida()).PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS).toBe(1_000_000n);
    expect(
      validarAmbiente({ PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS: '500000' })
        .PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS,
    ).toBe(500_000n);
    expect(nomesComErro({ PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS: '0' })).toEqual([
      'PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS',
    ]);
    expect(nomesComErro({ LIMITE_PLATAFORMA_POR_MINUTO: '0' })).toEqual([
      'LIMITE_PLATAFORMA_POR_MINUTO',
    ]);
  });
});
