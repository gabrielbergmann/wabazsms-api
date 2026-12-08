import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { LandingErros } from '../../dominio/landing.erros';
import {
  IMAGEM_LANDING_REPOSITORIO,
  type ImagemLandingRepositorio,
} from '../portas/imagem-landing.repositorio';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { landingDaOrganizacao } from './landing-visao';
import { ObjetosLanding } from './objetos-landing';

export interface EntradaRemoverImagemLanding {
  organizacaoId: string;
  landingId: string;
  imagemId: string;
}

/** RF11: tira a imagem da landing e apaga o objeto no S3 depois do commit. */
@Injectable()
export class RemoverImagemLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(IMAGEM_LANDING_REPOSITORIO) private readonly imagens: ImagemLandingRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly objetos: ObjetosLanding,
  ) {}

  executar(entrada: EntradaRemoverImagemLanding): Promise<void> {
    return this.transacao.emTransacao(async () => {
      const landing = landingDaOrganizacao(
        await this.landings.bloquearPorId(entrada.landingId),
        entrada.organizacaoId,
      );
      landing.exigirEditavel();
      const imagem = await this.imagens.buscar(landing.id, entrada.imagemId);
      if (imagem === null) throw LandingErros.imagemNaoEncontrada();
      await this.imagens.remover([imagem.id]);
      landing.esquecerImagem(imagem.id, this.relogio.agora());
      await this.landings.salvar(landing);
      this.objetos.removerDepois([imagem.chaveObjeto]);
    });
  }
}
