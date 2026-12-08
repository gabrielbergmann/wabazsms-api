import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  ARMAZENAMENTO_OBJETOS,
  type ArmazenamentoObjetos,
} from '../../../../compartilhado/aplicacao/armazenamento-objetos.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import type { Landing } from '../../dominio/landing.entidade';
import {
  IMAGEM_LANDING_REPOSITORIO,
  type ImagemLandingRepositorio,
} from '../portas/imagem-landing.repositorio';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';

/**
 * Objetos das imagens no S3 (RF11, RF22). A remoção roda depois do commit: se falhar, o
 * objeto fica órfão (logado com a chave), mas a landing nunca aponta para imagem sumida.
 */
@Injectable()
export class ObjetosLanding {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(IMAGEM_LANDING_REPOSITORIO) private readonly imagens: ImagemLandingRepositorio,
    @Inject(ARMAZENAMENTO_OBJETOS) private readonly armazenamento: ArmazenamentoObjetos,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ObjetosLanding.name);
  }

  /** Agenda a remoção dos objetos para depois do commit da transação corrente. */
  removerDepois(chaves: readonly string[]): void {
    if (chaves.length === 0) return;
    this.transacao.aposConfirmar(async () => {
      for (const chave of chaves) await this.removerAgora(chave);
    });
  }

  /** Remove já, sem propagar falha (objeto que ficou sem linha no banco). */
  async removerAgora(chave: string): Promise<void> {
    try {
      await this.armazenamento.remover(chave);
    } catch (erro) {
      this.logger.error({ err: erro, chaveObjeto: chave }, 'falha ao remover imagem de landing');
    }
  }

  /**
   * RF22, RF23: apaga a landing já bloqueada na transação corrente: tira as imagens da tabela,
   * descarta o conteúdo, libera o slug e remove os objetos depois do commit.
   */
  async apagar(landing: Landing, agora: Date): Promise<void> {
    const imagens = await this.imagens.listarDaLanding(landing.id);
    await this.imagens.remover(imagens.map((imagem) => imagem.id));
    landing.apagar(agora);
    await this.landings.salvar(landing);
    this.removerDepois(imagens.map((imagem) => imagem.chaveObjeto));
  }
}
