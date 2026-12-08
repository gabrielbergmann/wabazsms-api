import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Observable } from 'rxjs';
import type { Ambiente } from '../../../compartilhado/infraestrutura/config/ambiente.esquema';
import { LandingErros } from '../dominio/landing.erros';

/** Campo `multipart/form-data` com o arquivo da imagem. */
export const CAMPO_ARQUIVO = 'arquivo';

/**
 * Recorte do arquivo do multer (memória) que a rota usa. Tipo local para não depender de
 * `@types/multer` (spec 008, RNF03).
 */
export interface ArquivoEnviado {
  buffer: Buffer;
  size: number;
  mimetype: string;
  originalname: string;
}

/**
 * Lê o `multipart/form-data` do upload com o limite de `IMAGEM_TAMANHO_MAXIMO_BYTES`: o
 * multer para de ler acima do limite (RNF03) e a recusa vira `LANDING_IMAGEM_GRANDE_DEMAIS`.
 * Um arquivo só, em memória; o tipo declarado e o nome são ignorados (RF09).
 */
@Injectable()
export class UploadImagemInterceptor implements NestInterceptor {
  private readonly maximoBytes: number;
  private readonly interno: NestInterceptor;

  constructor(config: ConfigService<Ambiente, true>) {
    this.maximoBytes = config.get('IMAGEM_TAMANHO_MAXIMO_BYTES', { infer: true });
    const Interceptor = FileInterceptor(CAMPO_ARQUIVO, {
      limits: { fileSize: this.maximoBytes, files: 1, fields: 5, parts: 6 },
    });
    this.interno = new Interceptor();
  }

  async intercept(contexto: ExecutionContext, proximo: CallHandler): Promise<Observable<unknown>> {
    try {
      return await this.interno.intercept(contexto, proximo);
    } catch (erro) {
      if (erro instanceof PayloadTooLargeException) {
        throw LandingErros.imagemGrandeDemais(this.maximoBytes);
      }
      throw erro;
    }
  }
}
