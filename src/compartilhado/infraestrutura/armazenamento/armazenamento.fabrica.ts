import { S3Client } from '@aws-sdk/client-s3';
import type { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../config/ambiente.esquema';

/** Cliente S3 compatível configurado só por variável de ambiente (DP-13). */
export function criarClienteS3(config: ConfigService<Ambiente, true>): S3Client {
  return new S3Client({
    endpoint: config.get('S3_ENDPOINT', { infer: true }),
    region: config.get('S3_REGIAO', { infer: true }),
    forcePathStyle: config.get('S3_FORCAR_CAMINHO', { infer: true }),
    credentials: {
      accessKeyId: config.get('S3_ACCESS_KEY_ID', { infer: true }),
      secretAccessKey: config.get('S3_SECRET_ACCESS_KEY', { infer: true }),
    },
  });
}
