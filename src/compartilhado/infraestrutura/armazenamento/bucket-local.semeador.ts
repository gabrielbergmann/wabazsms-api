import { CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ehUrlLocal, type Semeador } from '../semeadores/semeador';
import type { Ambiente } from '../config/ambiente.esquema';
import { criarClienteS3 } from './armazenamento.fabrica';

/** Cria o bucket do S3 local (compose), se ainda não existir. */
export class BucketLocalSemeador implements Semeador {
  readonly nome = 'bucket do armazenamento S3 local';

  async executar(app: INestApplicationContext): Promise<void> {
    const config = app.get<ConfigService<Ambiente, true>>(ConfigService);
    const endpoint = config.get('S3_ENDPOINT', { infer: true });
    if (!ehUrlLocal(endpoint)) {
      throw new Error('o bucket so e criado pelo seed em S3 local');
    }
    const bucket = config.get('S3_BUCKET', { infer: true });
    const cliente = criarClienteS3(config);
    try {
      const existe = await cliente
        .send(new HeadBucketCommand({ Bucket: bucket }))
        .then(() => true)
        .catch(() => false);
      if (!existe) {
        await cliente.send(new CreateBucketCommand({ Bucket: bucket }));
      }
    } finally {
      cliente.destroy();
    }
  }
}
