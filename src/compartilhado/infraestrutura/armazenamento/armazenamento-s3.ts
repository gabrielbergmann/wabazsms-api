import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import type {
  ArmazenamentoObjetos,
  ObjetoArmazenado,
} from '../../aplicacao/armazenamento-objetos.porta';
import { ErroDominio } from '../../dominio/erro-dominio';

function erroArmazenamento(causa: unknown): ErroDominio {
  return new ErroDominio({
    codigo: 'ARMAZENAMENTO_FALHA',
    tipo: 'INTEGRACAO',
    mensagemUsuario: 'Não conseguimos acessar o arquivo agora. Tente de novo em alguns minutos.',
    contexto: { causa: causa instanceof Error ? causa.name : 'desconhecida' },
  });
}

/**
 * Armazenamento em S3 compatível (DP-13): S3 local no compose, provedor S3 em produção.
 * `forcePathStyle` vem do ambiente (S3_FORCAR_CAMINHO).
 */
export class ArmazenamentoS3 implements ArmazenamentoObjetos {
  constructor(
    private readonly cliente: S3Client,
    private readonly bucket: string,
  ) {}

  async gravar(chave: string, objeto: ObjetoArmazenado): Promise<void> {
    try {
      await this.cliente.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: chave,
          Body: objeto.conteudo,
          ContentType: objeto.tipoConteudo,
        }),
      );
    } catch (erro) {
      throw erroArmazenamento(erro);
    }
  }

  async ler(chave: string): Promise<ObjetoArmazenado | null> {
    try {
      const resposta = await this.cliente.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: chave }),
      );
      if (resposta.Body === undefined) return null;
      const bytes = await resposta.Body.transformToByteArray();
      return {
        conteudo: Buffer.from(bytes),
        tipoConteudo: resposta.ContentType ?? 'application/octet-stream',
      };
    } catch (erro) {
      if (erro instanceof NoSuchKey) return null;
      throw erroArmazenamento(erro);
    }
  }

  async remover(chave: string): Promise<void> {
    try {
      await this.cliente.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: chave }));
    } catch (erro) {
      throw erroArmazenamento(erro);
    }
  }
}
