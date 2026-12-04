import { describe, expect, it } from '@jest/globals';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../config/ambiente.esquema';
import { ArmazenamentoS3 } from './armazenamento-s3';
import { criarClienteS3 } from './armazenamento.fabrica';

/** Cliente real com `send` substituído: nenhuma chamada sai da máquina. */
function clienteFalso(resposta: (comando: unknown) => Promise<unknown>): S3Client {
  const cliente = new S3Client({ region: 'us-east-1' });
  Object.defineProperty(cliente, 'send', { value: resposta });
  return cliente;
}

const corpo = (texto: string) => ({
  transformToByteArray: () => Promise.resolve(new TextEncoder().encode(texto)),
});

describe('ArmazenamentoS3', () => {
  it('grava, le e remove no bucket configurado', async () => {
    const comandos: unknown[] = [];
    const cliente = clienteFalso((comando) => {
      comandos.push(comando);
      if (comando instanceof GetObjectCommand) {
        return Promise.resolve({ Body: corpo('ola'), ContentType: 'text/plain' });
      }
      return Promise.resolve({});
    });
    const armazenamento = new ArmazenamentoS3(cliente, 'bucket-teste');

    await armazenamento.gravar('a/b.txt', {
      conteudo: Buffer.from('ola'),
      tipoConteudo: 'text/plain',
    });
    const lido = await armazenamento.ler('a/b.txt');
    await armazenamento.remover('a/b.txt');

    expect(lido?.conteudo.toString()).toBe('ola');
    expect(lido?.tipoConteudo).toBe('text/plain');
    expect(comandos[0]).toBeInstanceOf(PutObjectCommand);
    expect(comandos[2]).toBeInstanceOf(DeleteObjectCommand);
    expect(comandos[0]).toMatchObject({
      input: { Bucket: 'bucket-teste', Key: 'a/b.txt', ContentType: 'text/plain' },
    });
  });

  it('devolve null para objeto inexistente ou sem corpo e usa tipo padrao', async () => {
    const ausente = new ArmazenamentoS3(
      clienteFalso(() => Promise.reject(new NoSuchKey({ message: 'nao existe', $metadata: {} }))),
      'b',
    );
    await expect(ausente.ler('x')).resolves.toBeNull();

    const semCorpo = new ArmazenamentoS3(
      clienteFalso(() => Promise.resolve({})),
      'b',
    );
    await expect(semCorpo.ler('x')).resolves.toBeNull();

    const semTipo = new ArmazenamentoS3(
      clienteFalso(() => Promise.resolve({ Body: corpo('1') })),
      'b',
    );
    await expect(semTipo.ler('x')).resolves.toMatchObject({
      tipoConteudo: 'application/octet-stream',
    });
  });

  it('converte falhas do S3 em erro de integracao', async () => {
    const armazenamento = new ArmazenamentoS3(
      clienteFalso(() => Promise.reject(new Error('rede'))),
      'b',
    );
    const esperado = { codigo: 'ARMAZENAMENTO_FALHA', tipo: 'INTEGRACAO' };
    await expect(
      armazenamento.gravar('x', { conteudo: Buffer.from(''), tipoConteudo: 'a/b' }),
    ).rejects.toMatchObject(esperado);
    await expect(armazenamento.ler('x')).rejects.toMatchObject(esperado);
    await expect(armazenamento.remover('x')).rejects.toMatchObject(esperado);
  });
});

describe('criarClienteS3', () => {
  it('usa endpoint, regiao, estilo de caminho e credenciais do ambiente', async () => {
    const cliente = criarClienteS3(
      new ConfigService<Ambiente, true>({
        S3_ENDPOINT: 'http://localhost:9300',
        S3_REGIAO: 'us-east-1',
        S3_FORCAR_CAMINHO: true,
        S3_ACCESS_KEY_ID: 'id-local',
        S3_SECRET_ACCESS_KEY: 'segredo-local',
      }),
    );
    expect(cliente.config.forcePathStyle).toBe(true);
    await expect(cliente.config.region()).resolves.toBe('us-east-1');
    await expect(cliente.config.credentials()).resolves.toMatchObject({ accessKeyId: 'id-local' });
    cliente.destroy();
  });
});
