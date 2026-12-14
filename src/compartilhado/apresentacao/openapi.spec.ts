import { describe, expect, it } from '@jest/globals';
import type { OpenAPIObject } from '@nestjs/swagger';
import { recortarDocumentoPublico } from './openapi';

function documentoCompleto(): OpenAPIObject {
  return {
    openapi: '3.0.0',
    info: { title: 'WabazSMS API', version: '1' },
    tags: [{ name: 'API pública' }, { name: 'Plataforma' }],
    paths: {
      '/v1/publica/pedidos': {
        post: {
          tags: ['API pública'],
          requestBody: {
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Entrada' } } },
          },
          responses: { '201': { description: 'ok' } },
        },
      },
      '/v1/plataforma/organizacoes': {
        get: {
          tags: ['Plataforma'],
          responses: {
            '200': {
              description: 'ok',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/Interno' } },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        Entrada: { type: 'object', properties: { nivel: { $ref: '#/components/schemas/Nivel' } } },
        Nivel: { type: 'string', enum: ['BRONZE'] },
        Interno: { type: 'object' },
        ProblemaDetalhado: { type: 'object' },
        EventoWebhook: { type: 'object' },
      },
      securitySchemes: {
        cookie: { type: 'apiKey', in: 'cookie', name: 'wabazsms_sessao' },
        chaveApi: { type: 'http', scheme: 'bearer' },
      },
    },
  };
}

describe('recortarDocumentoPublico', () => {
  it('mantém só as rotas do prefixo, os componentes que elas usam e a chave de API', () => {
    const recorte = recortarDocumentoPublico(documentoCompleto(), {
      prefixoRotas: '/v1/publica',
      esquemasExtras: ['EventoWebhook'],
    });

    expect(Object.keys(recorte.paths)).toEqual(['/v1/publica/pedidos']);
    expect(Object.keys(recorte.components?.schemas ?? {}).sort()).toEqual([
      'Entrada',
      'EventoWebhook',
      'Nivel',
      'ProblemaDetalhado',
    ]);
    expect(Object.keys(recorte.components?.securitySchemes ?? {})).toEqual(['chaveApi']);
    expect(recorte.tags).toEqual([{ name: 'API pública' }]);
  });

  it('não altera o documento original', () => {
    const original = documentoCompleto();
    recortarDocumentoPublico(original, { prefixoRotas: '/v1/publica' });

    expect(Object.keys(original.paths)).toHaveLength(2);
    expect(original.components?.schemas).toHaveProperty('Interno');
  });
});
