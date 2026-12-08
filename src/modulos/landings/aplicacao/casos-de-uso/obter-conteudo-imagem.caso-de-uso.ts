import { Inject, Injectable } from '@nestjs/common';
import {
  ARMAZENAMENTO_OBJETOS,
  type ArmazenamentoObjetos,
} from '../../../../compartilhado/aplicacao/armazenamento-objetos.porta';
import { LandingErros } from '../../dominio/landing.erros';
import {
  IMAGEM_LANDING_REPOSITORIO,
  type ImagemLandingRepositorio,
} from '../portas/imagem-landing.repositorio';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { landingDaOrganizacao } from './landing-visao';

export interface EntradaObterConteudoImagem {
  landingId: string;
  imagemId: string;
  /**
   * Organização ativa (editor do app). Ausente só no renderizador, que já resolveu a
   * landing pública ou a prévia.
   */
  organizacaoId?: string;
}

/** Bytes WebP de uma imagem da landing, lidos do S3 (bucket privado). */
@Injectable()
export class ObterConteudoImagemCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(IMAGEM_LANDING_REPOSITORIO) private readonly imagens: ImagemLandingRepositorio,
    @Inject(ARMAZENAMENTO_OBJETOS) private readonly armazenamento: ArmazenamentoObjetos,
  ) {}

  async executar(entrada: EntradaObterConteudoImagem): Promise<Buffer> {
    if (entrada.organizacaoId !== undefined) {
      landingDaOrganizacao(
        await this.landings.buscarPorId(entrada.landingId),
        entrada.organizacaoId,
      );
    }
    const imagem = await this.imagens.buscar(entrada.landingId, entrada.imagemId);
    if (imagem === null) throw LandingErros.imagemNaoEncontrada();
    const objeto = await this.armazenamento.ler(imagem.chaveObjeto).catch((): never => {
      throw LandingErros.armazenamentoIndisponivel();
    });
    if (objeto === null) throw LandingErros.imagemNaoEncontrada();
    return objeto.conteudo;
  }
}
