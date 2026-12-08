import { Inject, Injectable } from '@nestjs/common';
import {
  ARMAZENAMENTO_OBJETOS,
  type ArmazenamentoObjetos,
} from '../../../../compartilhado/aplicacao/armazenamento-objetos.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { MAXIMO_IMAGENS_GALERIA } from '../../dominio/dados-landing';
import {
  chaveObjetoImagem,
  type ImagemLanding,
  type UsoImagemLanding,
} from '../../dominio/imagem-landing';
import type { Landing } from '../../dominio/landing.entidade';
import { LandingErros } from '../../dominio/landing.erros';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../opcoes-landings';
import {
  IMAGEM_LANDING_REPOSITORIO,
  type ImagemLandingRepositorio,
} from '../portas/imagem-landing.repositorio';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import {
  PROCESSADOR_IMAGEM,
  type ProcessadorImagemPorta,
} from '../portas/processador-imagem.porta';
import { landingDaOrganizacao } from './landing-visao';
import { ObjetosLanding } from './objetos-landing';

export interface EntradaEnviarImagemLanding {
  organizacaoId: string;
  landingId: string;
  uso: UsoImagemLanding;
  conteudo: Buffer;
}

/** Tipo de conteúdo gravado no S3 (toda imagem é regravada em WebP). */
export const TIPO_CONTEUDO_IMAGEM = 'image/webp';

/**
 * RF09, RF10: valida e regrava a imagem, grava no S3 com chave gerada e liga à landing. O
 * logotipo novo substitui o anterior; a galeria aceita até seis. O objeto é gravado antes do
 * banco e removido se a transação falhar.
 */
@Injectable()
export class EnviarImagemLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(IMAGEM_LANDING_REPOSITORIO) private readonly imagens: ImagemLandingRepositorio,
    @Inject(PROCESSADOR_IMAGEM) private readonly processador: ProcessadorImagemPorta,
    @Inject(ARMAZENAMENTO_OBJETOS) private readonly armazenamento: ArmazenamentoObjetos,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
    private readonly objetos: ObjetosLanding,
  ) {}

  async executar(entrada: EntradaEnviarImagemLanding): Promise<ImagemLanding> {
    if (entrada.conteudo.length > this.opcoes.imagemTamanhoMaximoBytes) {
      throw LandingErros.imagemGrandeDemais(this.opcoes.imagemTamanhoMaximoBytes);
    }
    // Confere antes de processar para não gastar CPU com upload que será recusado.
    await this.conferir(
      landingDaOrganizacao(
        await this.landings.buscarPorId(entrada.landingId),
        entrada.organizacaoId,
      ),
      entrada.uso,
    );
    const processada = await this.processador.processar(entrada.conteudo);
    const imagem: ImagemLanding = {
      id: this.geradorId.gerar(),
      organizacaoId: entrada.organizacaoId,
      landingId: entrada.landingId,
      uso: entrada.uso,
      chaveObjeto: '',
      largura: processada.largura,
      altura: processada.altura,
      tamanhoBytes: processada.conteudo.length,
      criadoEm: this.relogio.agora(),
    };
    imagem.chaveObjeto = chaveObjetoImagem(imagem.landingId, imagem.id);
    try {
      await this.armazenamento.gravar(imagem.chaveObjeto, {
        conteudo: processada.conteudo,
        tipoConteudo: TIPO_CONTEUDO_IMAGEM,
      });
    } catch {
      throw LandingErros.armazenamentoIndisponivel();
    }
    try {
      await this.transacao.emTransacao(() => this.ligar(entrada, imagem));
    } catch (erro) {
      await this.objetos.removerAgora(imagem.chaveObjeto);
      throw erro;
    }
    return imagem;
  }

  private async ligar(entrada: EntradaEnviarImagemLanding, imagem: ImagemLanding): Promise<void> {
    const landing = landingDaOrganizacao(
      await this.landings.bloquearPorId(entrada.landingId),
      entrada.organizacaoId,
    );
    await this.conferir(landing, entrada.uso);
    const agora = this.relogio.agora();
    await this.imagens.inserir(imagem);
    if (entrada.uso === 'GALERIA') {
      landing.adicionarImagemGaleria(imagem.id, agora);
    } else {
      landing.definirLogo(imagem.id, agora);
      // Todo logotipo anterior sai (inclusive um que o cliente já tinha desligado no PATCH).
      const anteriores = (await this.imagens.listarDaLanding(landing.id)).filter(
        (existente) => existente.uso === 'LOGO' && existente.id !== imagem.id,
      );
      await this.imagens.remover(anteriores.map((anterior) => anterior.id));
      this.objetos.removerDepois(anteriores.map((anterior) => anterior.chaveObjeto));
    }
    await this.landings.salvar(landing);
  }

  private async conferir(landing: Landing, uso: UsoImagemLanding): Promise<void> {
    landing.exigirEditavel();
    if (uso === 'GALERIA') {
      const galeria = await this.imagens.contar(landing.id, 'GALERIA');
      if (galeria >= MAXIMO_IMAGENS_GALERIA) {
        throw LandingErros.imagemLimite(MAXIMO_IMAGENS_GALERIA);
      }
    }
  }
}
