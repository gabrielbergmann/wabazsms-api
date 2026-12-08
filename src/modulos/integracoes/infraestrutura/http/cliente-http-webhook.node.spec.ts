import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { OPCOES_INTEGRACOES_TESTE } from '../../../../../test/falsos/integracoes';
import { ServidorHttpFalso } from '../../../../../test/falsos/servidor-http-falso';
import type { OpcoesIntegracoes } from '../../aplicacao/opcoes-integracoes';
import type { EnvioWebhook } from '../../aplicacao/portas/cliente-http-webhook.porta';
import type { ValidadorDestinoPorta } from '../../aplicacao/portas/validador-destino.porta';
import { ValidadorDestinoBlockList } from '../seguranca/validador-destino.blocklist';
import {
  ClienteHttpWebhookNode,
  ERRO_DESTINO_NAO_PERMITIDO,
  ERRO_TEMPO_LIMITE,
} from './cliente-http-webhook.node';

const CORPO = '{"id":"e1","tipo":"webhook.teste","dados":{"mensagem":"Teste"}}';

const envio = (url: string, mudancas: Partial<EnvioWebhook> = {}): EnvioWebhook => ({
  url,
  corpo: CORPO,
  cabecalhos: {
    'Content-Type': 'application/json',
    'User-Agent': 'WabazSMS-Webhooks/1',
    'X-WabazSMS-Evento': 'webhook.teste',
    'X-WabazSMS-Assinatura': 'v1=abc',
  },
  tempoLimiteMs: 2_000,
  ...mudancas,
});

/** Validador que libera tudo: simula um nome que resolve para endereço público. */
const liberaTudo: ValidadorDestinoPorta = { enderecoProibido: () => false };

function cliente(
  opcoes: Partial<OpcoesIntegracoes>,
  validador: ValidadorDestinoPorta = new ValidadorDestinoBlockList(),
): ClienteHttpWebhookNode {
  return new ClienteHttpWebhookNode(validador, { ...OPCOES_INTEGRACOES_TESTE, ...opcoes });
}

describe('ClienteHttpWebhookNode (RF21, RF22, RF27)', () => {
  let servidor: ServidorHttpFalso;
  let base: string;

  beforeEach(async () => {
    servidor = new ServidorHttpFalso();
    base = await servidor.iniciar();
  });

  afterEach(async () => {
    await servidor.parar();
  });

  it('envia POST com o corpo exato e os cabeçalhos; 2xx é sucesso', async () => {
    servidor.rota = () => ({ status: 204, corpo: '' });
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(
      envio(`${base}/receber?token=x`),
    );
    expect(resultado).toMatchObject({ statusHttp: 204, erro: null });
    expect(resultado.duracaoMs).toBeGreaterThanOrEqual(0);
    const [recebida] = servidor.recebidas;
    expect(recebida?.metodo).toBe('POST');
    expect(recebida?.caminho).toBe('/receber');
    expect(recebida?.corpo).toBe(CORPO);
    expect(recebida?.cabecalhos).toMatchObject({
      'content-type': 'application/json',
      'user-agent': 'WabazSMS-Webhooks/1',
      'x-wabazsms-evento': 'webhook.teste',
      'x-wabazsms-assinatura': 'v1=abc',
      'content-length': String(Buffer.byteLength(CORPO)),
    });
  });

  it('302 conta como falha e o redirecionamento não é seguido; o corpo da resposta é descartado', async () => {
    servidor.rota = (req) =>
      req.caminho === '/destino'
        ? { status: 200, corpo: 'ok' }
        : { status: 302, corpo: 'segredo-do-receptor' };
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(envio(`${base}/x`));
    expect(resultado).toMatchObject({ statusHttp: 302, erro: 'resposta HTTP 302' });
    expect(JSON.stringify(resultado)).not.toContain('segredo-do-receptor');
    expect(servidor.recebidas).toHaveLength(1);
  });

  it('5xx conta como falha com o status gravado', async () => {
    servidor.rota = () => ({ status: 500, corpo: 'erro' });
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(envio(base));
    expect(resultado).toMatchObject({ statusHttp: 500, erro: 'resposta HTTP 500' });
  });

  it('aborta no tempo limite', async () => {
    servidor.rota = () => ({ status: 200, corpo: 'tarde', atrasoMs: 1_000 });
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(
      envio(base, { tempoLimiteMs: 50 }),
    );
    expect(resultado).toMatchObject({ statusHttp: null, erro: ERRO_TEMPO_LIMITE });
  });

  it('RF27: sem rede privada, IP literal de loopback não recebe conexão', async () => {
    const resultado = await cliente({ redePrivadaPermitida: false }).enviar(envio(base));
    expect(resultado).toMatchObject({ statusHttp: null, erro: ERRO_DESTINO_NAO_PERMITIDO });
    expect(servidor.recebidas).toHaveLength(0);
  });

  it('RF27: sem rede privada, nome que resolve para 127.0.0.1 não recebe conexão', async () => {
    const url = base.replace('127.0.0.1', 'localhost');
    const resultado = await cliente({ redePrivadaPermitida: false }).enviar(envio(url));
    expect(resultado).toMatchObject({ statusHttp: null, erro: ERRO_DESTINO_NAO_PERMITIDO });
    expect(servidor.recebidas).toHaveLength(0);
  });

  it('nome com todos os endereços permitidos conecta pelo lookup próprio', async () => {
    servidor.rota = () => ({ status: 200, corpo: 'ok' });
    const url = base.replace('127.0.0.1', 'localhost');
    const resultado = await cliente({ redePrivadaPermitida: false }, liberaTudo).enviar(envio(url));
    expect(resultado).toMatchObject({ statusHttp: 200, erro: null });
    expect(servidor.recebidas).toHaveLength(1);
  });

  it('com rede privada liberada (só fora de produção), entrega em localhost', async () => {
    servidor.rota = () => ({ status: 200, corpo: 'ok' });
    const url = base.replace('127.0.0.1', 'localhost');
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(envio(url));
    expect(resultado).toMatchObject({ statusHttp: 200, erro: null });
  });

  it('recusa URL inválida ou de outro protocolo sem conectar', async () => {
    const http = cliente({ redePrivadaPermitida: true });
    await expect(http.enviar(envio('nao e url'))).resolves.toMatchObject({
      statusHttp: null,
      erro: 'URL de destino inválida',
    });
    await expect(http.enviar(envio('ftp://127.0.0.1/x'))).resolves.toMatchObject({
      erro: 'URL de destino inválida',
    });
  });

  it('falha de conexão vira erro resumido com o código', async () => {
    const porta = new URL(base).port;
    await servidor.parar();
    servidor = new ServidorHttpFalso();
    base = await servidor.iniciar();
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(
      envio(`http://127.0.0.1:${porta}`),
    );
    expect(resultado.statusHttp).toBeNull();
    expect(resultado.erro).toMatch(/^falha de conexão \(/);
  });

  it('https para um servidor sem TLS falha sem travar', async () => {
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(
      envio(base.replace('http:', 'https:')),
    );
    expect(resultado.statusHttp).toBeNull();
    expect(resultado.erro).toMatch(/^falha de conexão \(/);
  });

  it('cabeçalho inválido é recusado pelo Node antes de conectar', async () => {
    const resultado = await cliente({ redePrivadaPermitida: true }).enviar(
      envio(base, { cabecalhos: { 'X-Quebrado': 'a\r\nb' } }),
    );
    expect(resultado.statusHttp).toBeNull();
    expect(resultado.erro).toMatch(/^falha de conexão \(/);
    expect(servidor.recebidas).toHaveLength(0);
  });
});
