import type { CampoInvalido } from '../../../compartilhado/dominio/erro-dominio';
import {
  aplicarSecoes,
  type DadosLanding,
  dadosApagados,
  imagensCitadas,
  pendenciasParaPublicar,
  type SecoesLanding,
  VERSAO_DADOS_LANDING,
} from './dados-landing';
import { LandingErros } from './landing.erros';
import { type PrazoLanding, prazoEmMs } from './prazo-landing.valor';
import type { SlugLanding } from './slug-landing.valor';

export const STATUS_LANDING = ['RASCUNHO', 'PUBLICADA', 'VENCIDA', 'RETIRADA', 'APAGADA'] as const;

export type StatusLanding = (typeof STATUS_LANDING)[number];

const MS_POR_DIA = 86_400_000;
const MOTIVO_MINIMO = 3;
const MOTIVO_MAXIMO = 500;

export interface PropsLanding {
  id: string;
  organizacaoId: string;
  nome: string;
  /** `null` só quando `APAGADA` (slug liberado, RF22). */
  slug: string | null;
  status: StatusLanding;
  dados: DadosLanding;
  versaoDados: number;
  publicadaPrimeiraVezEm: Date | null;
  venceEm: Date | null;
  vencidaEm: Date | null;
  /** `venceEm` para o qual o aviso já foi dado (RF20: um aviso por vencimento). */
  avisoVencimentoPara: Date | null;
  retiradaEm: Date | null;
  retiradaMotivo: string | null;
  retiradaPorUsuarioId: string | null;
  apagadaEm: Date | null;
  criadoPorUsuarioId: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovaLanding {
  id: string;
  organizacaoId: string;
  nome: string;
  slug: SlugLanding;
  dados: DadosLanding;
  criadoPorUsuarioId: string;
  agora: Date;
}

/** Vencimento antes e depois de uma publicação ou renovação (vai para a publicação paga). */
export interface MudancaVencimento {
  venceEmAntes: Date | null;
  venceEmDepois: Date;
}

/**
 * Landing de verificação (spec 008). Estados: `RASCUNHO` → `PUBLICADA` → `VENCIDA` (renovável
 * por `janelaDias`) → `APAGADA` depois da retenção; `RETIRADA` pela plataforma (RF24). A
 * página só é servida enquanto `PUBLICADA` e `venceEm > agora` (RF21), mesmo que a tarefa
 * que grava `VENCIDA` atrase.
 */
export class Landing {
  private constructor(private props: PropsLanding) {}

  static criar(nova: NovaLanding): Landing {
    return new Landing({
      id: nova.id,
      organizacaoId: nova.organizacaoId,
      nome: nova.nome,
      slug: nova.slug.valor,
      status: 'RASCUNHO',
      dados: nova.dados,
      versaoDados: VERSAO_DADOS_LANDING,
      publicadaPrimeiraVezEm: null,
      venceEm: null,
      vencidaEm: null,
      avisoVencimentoPara: null,
      retiradaEm: null,
      retiradaMotivo: null,
      retiradaPorUsuarioId: null,
      apagadaEm: null,
      criadoPorUsuarioId: nova.criadoPorUsuarioId,
      criadoEm: nova.agora,
      atualizadoEm: nova.agora,
    });
  }

  static reconstituir(props: PropsLanding): Landing {
    return new Landing({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get organizacaoId(): string {
    return this.props.organizacaoId;
  }

  get status(): StatusLanding {
    return this.props.status;
  }

  get slug(): string | null {
    return this.props.slug;
  }

  get dados(): DadosLanding {
    return this.props.dados;
  }

  get venceEm(): Date | null {
    return this.props.venceEm;
  }

  /** Cópia das propriedades para persistir e montar respostas. */
  paraProps(): PropsLanding {
    return { ...this.props };
  }

  /** Página servida ao visitante agora (RF21, RF25). */
  estaNoAr(agora: Date): boolean {
    return (
      this.props.status === 'PUBLICADA' &&
      this.props.venceEm !== null &&
      this.props.venceEm.getTime() > agora.getTime()
    );
  }

  /**
   * `VENCIDA` gravada ou `PUBLICADA` com `venceEm` já passado (a tarefa ainda não rodou). A
   * resposta ao app mostra o status efetivo.
   */
  statusEfetivo(agora: Date): StatusLanding {
    return this.props.status === 'PUBLICADA' && !this.estaNoAr(agora)
      ? 'VENCIDA'
      : this.props.status;
  }

  /** O slug só muda antes da primeira publicação (RF05). */
  slugEditavel(): boolean {
    return this.props.publicadaPrimeiraVezEm === null && this.editavel();
  }

  /** Até quando a renovação é aceita (RF18); `null` fora de `VENCIDA`. */
  renovavelAte(agora: Date, janelaDias: number): Date | null {
    const venceEm = this.props.venceEm;
    if (this.statusEfetivo(agora) !== 'VENCIDA' || venceEm === null) return null;
    return new Date(venceEm.getTime() + janelaDias * MS_POR_DIA);
  }

  pendencias(): CampoInvalido[] {
    return pendenciasParaPublicar(this.props.dados);
  }

  /** RF08: `RETIRADA` e `APAGADA` recusam edição, upload, prévia e publicação. */
  exigirEditavel(): void {
    if (!this.editavel()) throw LandingErros.edicaoNaoPermitida();
  }

  renomear(nome: string, agora: Date): void {
    this.exigirEditavel();
    this.props.nome = nome;
    this.props.atualizadoEm = agora;
  }

  trocarSlug(slug: SlugLanding, agora: Date): void {
    this.exigirEditavel();
    if (slug.valor === this.props.slug) return;
    if (!this.slugEditavel()) throw LandingErros.slugNaoEditavel();
    this.props.slug = slug.valor;
    this.props.atualizadoEm = agora;
  }

  /**
   * RF03: substitui as seções enviadas. Toda imagem citada pela identidade visual precisa
   * pertencer à landing (`imagensDaLanding`).
   */
  atualizarDados(secoes: SecoesLanding, imagensDaLanding: readonly string[], agora: Date): void {
    this.exigirEditavel();
    const dados = aplicarSecoes(this.props.dados, secoes);
    const conhecidas = new Set(imagensDaLanding);
    if (imagensCitadas(dados.identidadeVisual).some((id) => !conhecidas.has(id))) {
      throw LandingErros.imagemNaoEncontrada();
    }
    this.props.dados = dados;
    this.props.atualizadoEm = agora;
  }

  /** Upload de logotipo (RF10): o novo substitui o anterior; devolve o id substituído. */
  definirLogo(imagemId: string, agora: Date): string | null {
    this.exigirEditavel();
    const anterior = this.props.dados.identidadeVisual.logoImagemId;
    this.trocarIdentidade({ logoImagemId: imagemId }, agora);
    return anterior;
  }

  adicionarImagemGaleria(imagemId: string, agora: Date): void {
    this.exigirEditavel();
    const galeria = this.props.dados.identidadeVisual.galeriaImagemIds;
    this.trocarIdentidade({ galeriaImagemIds: [...galeria, imagemId] }, agora);
  }

  /** Tira a imagem removida (RF11) do logotipo ou da galeria. */
  esquecerImagem(imagemId: string, agora: Date): void {
    this.exigirEditavel();
    const identidade = this.props.dados.identidadeVisual;
    this.trocarIdentidade(
      {
        logoImagemId: identidade.logoImagemId === imagemId ? null : identidade.logoImagemId,
        galeriaImagemIds: identidade.galeriaImagemIds.filter((id) => id !== imagemId),
      },
      agora,
    );
  }

  /**
   * RF13: só `RASCUNHO` completo é publicado; `venceEm = agora + prazo`. A cobrança é feita
   * pelo caso de uso na mesma transação.
   */
  publicar(prazo: PrazoLanding, agora: Date): MudancaVencimento {
    this.exigirEditavel();
    if (this.props.status !== 'RASCUNHO') throw LandingErros.jaPublicada();
    const pendencias = this.pendencias();
    if (pendencias.length > 0) throw LandingErros.incompleta(pendencias);
    const venceEmDepois = new Date(agora.getTime() + prazoEmMs(prazo));
    this.props.status = 'PUBLICADA';
    this.props.publicadaPrimeiraVezEm = agora;
    this.props.venceEm = venceEmDepois;
    this.props.vencidaEm = null;
    this.props.atualizadoEm = agora;
    return { venceEmAntes: null, venceEmDepois };
  }

  /**
   * RF18, RF19: renova `PUBLICADA` ou `VENCIDA` há no máximo `janelaDias`, somando o prazo a
   * `max(venceEm, agora)`, e volta a `PUBLICADA`.
   */
  renovar(prazo: PrazoLanding, agora: Date, janelaDias: number): MudancaVencimento {
    const status = this.props.status;
    const venceEmAntes = this.props.venceEm;
    if ((status !== 'PUBLICADA' && status !== 'VENCIDA') || venceEmAntes === null) {
      throw LandingErros.renovacaoNaoPermitida();
    }
    const limite = venceEmAntes.getTime() + janelaDias * MS_POR_DIA;
    if (agora.getTime() > limite) throw LandingErros.renovacaoForaDoPrazo(janelaDias);
    const base = Math.max(venceEmAntes.getTime(), agora.getTime());
    const venceEmDepois = new Date(base + prazoEmMs(prazo));
    this.props.status = 'PUBLICADA';
    this.props.venceEm = venceEmDepois;
    this.props.vencidaEm = null;
    this.props.atualizadoEm = agora;
    return { venceEmAntes, venceEmDepois };
  }

  /**
   * RF21: grava `VENCIDA` (com `vencidaEm = venceEm`) se o vencimento passou. Sem efeito se a
   * landing foi renovada (`venceEm` diferente do esperado pelo job) ou já saiu do ar.
   */
  vencer(agora: Date, venceEmEsperado?: Date): boolean {
    const venceEm = this.props.venceEm;
    if (this.props.status !== 'PUBLICADA' || venceEm === null || this.estaNoAr(agora)) return false;
    if (venceEmEsperado !== undefined && venceEmEsperado.getTime() !== venceEm.getTime()) {
      return false;
    }
    this.props.status = 'VENCIDA';
    this.props.vencidaEm = venceEm;
    this.props.atualizadoEm = agora;
    return true;
  }

  /**
   * RF20: avisa uma vez por vencimento, a partir de `venceEm − antecedência` e enquanto a
   * página está no ar. Sem efeito para vencimento antigo (renovação) ou já avisado.
   */
  registrarAviso(agora: Date, antecedenciaMs: number, venceEmEsperado?: Date): boolean {
    const venceEm = this.props.venceEm;
    if (!this.estaNoAr(agora) || venceEm === null) return false;
    if (venceEmEsperado !== undefined && venceEmEsperado.getTime() !== venceEm.getTime()) {
      return false;
    }
    if (this.props.avisoVencimentoPara?.getTime() === venceEm.getTime()) return false;
    if (venceEm.getTime() - antecedenciaMs > agora.getTime()) return false;
    this.props.avisoVencimentoPara = venceEm;
    this.props.atualizadoEm = agora;
    return true;
  }

  /** RF24: retirada pela plataforma, sem reembolso; repetir não muda nada. */
  retirar(motivo: string, usuarioId: string, agora: Date): boolean {
    const texto = motivo.trim();
    if (texto.length < MOTIVO_MINIMO || texto.length > MOTIVO_MAXIMO) {
      throw LandingErros.motivoRetiradaInvalido();
    }
    if (this.props.status === 'RETIRADA') return false;
    if (this.props.status === 'APAGADA') throw LandingErros.edicaoNaoPermitida();
    this.props.status = 'RETIRADA';
    this.props.retiradaEm = agora;
    this.props.retiradaMotivo = texto;
    this.props.retiradaPorUsuarioId = usuarioId;
    this.props.atualizadoEm = agora;
    return true;
  }

  /** RF23: o cliente exclui só `RASCUNHO` ou vencida (inclusive vencida ainda não gravada). */
  exigirExcluivel(agora: Date): void {
    const status = this.statusEfetivo(agora);
    if (status !== 'RASCUNHO' && status !== 'VENCIDA') throw LandingErros.naoPodeExcluir();
  }

  /**
   * RF22: `VENCIDA` ou `RETIRADA` antes do limite da retenção (as datas gravadas pela tarefa
   * e pela retirada).
   */
  retencaoVencida(limite: Date): boolean {
    const desde =
      this.props.status === 'VENCIDA'
        ? this.props.vencidaEm
        : this.props.status === 'RETIRADA'
          ? this.props.retiradaEm
          : null;
    return desde !== null && desde.getTime() < limite.getTime();
  }

  /**
   * RF22, RF23: apaga o conteúdo e libera o slug; o registro e as publicações pagas ficam.
   * As imagens são apagadas pelo caso de uso (S3 e tabela).
   */
  apagar(agora: Date): void {
    if (this.props.status === 'APAGADA') return;
    this.props.status = 'APAGADA';
    this.props.slug = null;
    this.props.dados = dadosApagados();
    this.props.avisoVencimentoPara = null;
    this.props.apagadaEm = agora;
    this.props.atualizadoEm = agora;
  }

  private editavel(): boolean {
    return this.props.status !== 'RETIRADA' && this.props.status !== 'APAGADA';
  }

  private trocarIdentidade(mudanca: Partial<DadosLanding['identidadeVisual']>, agora: Date): void {
    this.props.dados = {
      ...this.props.dados,
      identidadeVisual: { ...this.props.dados.identidadeVisual, ...mudanca },
    };
    this.props.atualizadoEm = agora;
  }
}
