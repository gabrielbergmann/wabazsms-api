import type { PinoLogger } from 'nestjs-pino';
import type {
  ArmazenamentoObjetos,
  ObjetoArmazenado,
} from '../../src/compartilhado/aplicacao/armazenamento-objetos.porta';
import { Dinheiro } from '../../src/compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../src/compartilhado/dominio/erro-dominio';
import { ApagarLandingsVencidasCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/apagar-landings-vencidas.caso-de-uso';
import { AtualizarLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/atualizar-landing.caso-de-uso';
import { AvisarVencimentoLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/avisar-vencimento-landing.caso-de-uso';
import { CriarLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/criar-landing.caso-de-uso';
import { DefinirPrecoLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/definir-preco-landing.caso-de-uso';
import { EnviarImagemLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/enviar-imagem-landing.caso-de-uso';
import { ExcluirLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/excluir-landing.caso-de-uso';
import { GerarPreviaLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/gerar-previa-landing.caso-de-uso';
import { MontadorLandings } from '../../src/modulos/landings/aplicacao/casos-de-uso/landing-visao';
import { ListarLandingsCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/listar-landings.caso-de-uso';
import { ListarModelosLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/listar-modelos-landing.caso-de-uso';
import { ListarPrecosLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/listar-precos-landing.caso-de-uso';
import { ListarPublicacoesCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/listar-publicacoes.caso-de-uso';
import { ObjetosLanding } from '../../src/modulos/landings/aplicacao/casos-de-uso/objetos-landing';
import { ObterConteudoImagemCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/obter-conteudo-imagem.caso-de-uso';
import { ObterLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/obter-landing.caso-de-uso';
import { ObterTextosLegaisPadraoCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/obter-textos-legais-padrao.caso-de-uso';
import { PublicacaoPaga } from '../../src/modulos/landings/aplicacao/casos-de-uso/publicacao-paga';
import { PublicarLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/publicar-landing.caso-de-uso';
import { RemoverImagemLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/remover-imagem-landing.caso-de-uso';
import { RenovarLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/renovar-landing.caso-de-uso';
import { ResolverLandingPublicaCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/resolver-landing-publica.caso-de-uso';
import { RetirarLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/retirar-landing.caso-de-uso';
import { ContarLandingsDaOrganizacaoCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/contar-landings-da-organizacao.caso-de-uso';
import { ListarLandingsPlataformaCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/listar-landings-plataforma.caso-de-uso';
import { ObterLandingPlataformaCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/obter-landing-plataforma.caso-de-uso';
import { VarrerLandingsCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/varrer-landings.caso-de-uso';
import { VencerLandingCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/vencer-landing.caso-de-uso';
import { VerificarSlugCasoDeUso } from '../../src/modulos/landings/aplicacao/casos-de-uso/verificar-slug.caso-de-uso';
import type { OpcoesLandings } from '../../src/modulos/landings/aplicacao/opcoes-landings';
import type { AgendadorLandingsPorta } from '../../src/modulos/landings/aplicacao/portas/agendador-landings.porta';
import type {
  CarteiraLandingsPorta,
  CobrancaLanding,
} from '../../src/modulos/landings/aplicacao/portas/carteira-landings.porta';
import type { ImagemLandingRepositorio } from '../../src/modulos/landings/aplicacao/portas/imagem-landing.repositorio';
import type {
  FiltroLandings,
  LandingRepositorio,
  PaginaLandings,
} from '../../src/modulos/landings/aplicacao/portas/landing.repositorio';
import type {
  AvisoVencimentoLanding,
  NotificadorLandingsPorta,
} from '../../src/modulos/landings/aplicacao/portas/notificador-landings.porta';
import type { OrganizacaoSituacaoPorta } from '../../src/modulos/landings/aplicacao/portas/organizacao-situacao.porta';
import type { PrecoLandingRepositorio } from '../../src/modulos/landings/aplicacao/portas/preco-landing.repositorio';
import type {
  ImagemProcessada,
  ProcessadorImagemPorta,
} from '../../src/modulos/landings/aplicacao/portas/processador-imagem.porta';
import type { PublicacaoLandingRepositorio } from '../../src/modulos/landings/aplicacao/portas/publicacao-landing.repositorio';
import type { TokenPreviaPorta } from '../../src/modulos/landings/aplicacao/portas/token-previa.porta';
import { type DadosLanding, dadosIniciais } from '../../src/modulos/landings/dominio/dados-landing';
import type {
  ImagemLanding,
  UsoImagemLanding,
} from '../../src/modulos/landings/dominio/imagem-landing';
import { Landing, type PropsLanding } from '../../src/modulos/landings/dominio/landing.entidade';
import { LandingErros } from '../../src/modulos/landings/dominio/landing.erros';
import type { PrazoLanding } from '../../src/modulos/landings/dominio/prazo-landing.valor';
import type { PrecoLanding } from '../../src/modulos/landings/dominio/preco-landing';
import type { PublicacaoLanding } from '../../src/modulos/landings/dominio/publicacao-landing';
import {
  AuditoriaMemoria,
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from './provedores.falsos';

export const ORGANIZACAO_ID = '0193a3f2-0000-7000-8000-0000000000a1';
export const OUTRA_ORGANIZACAO_ID = '0193a3f2-0000-7000-8000-0000000000a2';
export const USUARIO_ID = '0193a3f2-0000-7000-8000-0000000000a3';
export const ADMIN_PLATAFORMA_ID = '0193a3f2-0000-7000-8000-0000000000a4';

/** Formulário com todos os obrigatórios para publicar (RF15). */
export function dadosCompletos(): DadosLanding {
  return {
    empresa: { nomeEmpresa: 'Atlas Comunicação Digital', descricao: 'Agência digital.' },
    contato: {
      whatsapp: '5511988427310',
      email: 'contato@atlas.com.br',
      endereco: 'Av. Paulista, 1374',
      cidade: 'São Paulo',
      uf: 'SP',
    },
    institucional: { sobre: 'Somos uma agência.', servicos: [{ titulo: 'Estratégia' }] },
    legal: { politicaPrivacidade: 'Política.', termosUso: 'Termos.' },
    identidadeVisual: dadosIniciais().identidadeVisual,
  };
}

export function opcoesLandings(mudancas: Partial<OpcoesLandings> = {}): OpcoesLandings {
  return {
    dominioBase: 'lp.localhost',
    protocolo: 'http',
    porta: 3333,
    previaValidadeSegundos: 1800,
    avisoAntecedenciaMs: 6 * 3_600_000,
    renovacaoJanelaDias: 7,
    retencaoDias: 30,
    maximoPorOrganizacao: 20,
    imagemTamanhoMaximoBytes: 5_242_880,
    imagemDimensaoMaximaPixels: 4000,
    ...mudancas,
  };
}

/** Logger que guarda as mensagens de erro (para conferir que nada sensível é logado). */
export function loggerMemoria(): PinoLogger & { erros: unknown[][] } {
  const erros: unknown[][] = [];
  const nada = (): void => undefined;
  return {
    erros,
    setContext: nada,
    warn: nada,
    info: nada,
    debug: nada,
    error: (...args: unknown[]) => {
      erros.push(args);
    },
  } as unknown as PinoLogger & { erros: unknown[][] };
}

/** Repositório em memória: cada leitura devolve uma cópia nova, como o banco. */
export class LandingsMemoria implements LandingRepositorio {
  readonly linhas = new Map<string, PropsLanding>();
  readonly bloqueios: string[] = [];
  ultimoFiltro: FiltroLandings | null = null;
  erroSalvar: Error | null = null;

  inserir(landing: Landing): Promise<void> {
    this.exigirSlugLivre(landing);
    this.linhas.set(landing.id, landing.paraProps());
    return Promise.resolve();
  }

  salvar(landing: Landing): Promise<void> {
    if (this.erroSalvar !== null) return Promise.reject(this.erroSalvar);
    this.exigirSlugLivre(landing);
    this.linhas.set(landing.id, landing.paraProps());
    return Promise.resolve();
  }

  buscarPorId(id: string): Promise<Landing | null> {
    const props = this.linhas.get(id);
    return Promise.resolve(props === undefined ? null : Landing.reconstituir(clonar(props)));
  }

  bloquearPorId(id: string): Promise<Landing | null> {
    this.bloqueios.push(id);
    return this.buscarPorId(id);
  }

  buscarPorSlug(slug: string): Promise<Landing | null> {
    const props = this.todas().find((linha) => linha.slug === slug);
    return Promise.resolve(props === undefined ? null : Landing.reconstituir(clonar(props)));
  }

  slugEmUso(slug: string): Promise<boolean> {
    return Promise.resolve(this.todas().some((linha) => linha.slug === slug));
  }

  contarNaoApagadas(organizacaoId: string): Promise<number> {
    return Promise.resolve(
      this.todas().filter(
        (linha) => linha.organizacaoId === organizacaoId && linha.status !== 'APAGADA',
      ).length,
    );
  }

  listar(filtro: FiltroLandings): Promise<PaginaLandings> {
    this.ultimoFiltro = filtro;
    const itens = this.todas()
      .filter(
        (linha) =>
          filtro.organizacaoId === undefined || linha.organizacaoId === filtro.organizacaoId,
      )
      .filter(
        (linha) =>
          filtro.slug === undefined || (linha.slug?.includes(filtro.slug.toLowerCase()) ?? false),
      )
      .map((linha) => Landing.reconstituir(clonar(linha)))
      .filter((landing) =>
        filtro.status === undefined
          ? landing.status !== 'APAGADA'
          : landing.statusEfetivo(filtro.agora) === filtro.status,
      )
      .sort((a, b) => b.paraProps().criadoEm.getTime() - a.paraProps().criadoEm.getTime());
    const inicio = (filtro.pagina - 1) * filtro.tamanho;
    return Promise.resolve({
      itens: itens.slice(inicio, inicio + filtro.tamanho),
      total: itens.length,
    });
  }

  publicadasVencidas(agora: Date, limite: number): Promise<Landing[]> {
    return this.filtrar(
      (p) => p.status === 'PUBLICADA' && p.venceEm !== null && p.venceEm <= agora,
      limite,
    );
  }

  publicadasParaAvisar(agora: Date, ate: Date, limite: number): Promise<Landing[]> {
    return this.filtrar(
      (p) =>
        p.status === 'PUBLICADA' &&
        p.venceEm !== null &&
        p.venceEm > agora &&
        p.venceEm <= ate &&
        p.avisoVencimentoPara?.getTime() !== p.venceEm.getTime(),
      limite,
    );
  }

  comRetencaoVencida(limite: Date, quantidade: number): Promise<Landing[]> {
    return this.filtrar(
      (p) =>
        (p.status === 'VENCIDA' && p.vencidaEm !== null && p.vencidaEm < limite) ||
        (p.status === 'RETIRADA' && p.retiradaEm !== null && p.retiradaEm < limite),
      quantidade,
    );
  }

  /** Grava direto (estado montado pelo teste). */
  gravar(props: PropsLanding): void {
    this.linhas.set(props.id, clonar(props));
  }

  props(id: string): PropsLanding {
    const props = this.linhas.get(id);
    if (props === undefined) throw new Error(`landing ${id} não existe`);
    return props;
  }

  private exigirSlugLivre(landing: Landing): void {
    const slug = landing.slug;
    if (slug === null) return;
    if (this.todas().some((linha) => linha.slug === slug && linha.id !== landing.id)) {
      throw LandingErros.slugIndisponivel();
    }
  }

  private todas(): PropsLanding[] {
    return [...this.linhas.values()];
  }

  private filtrar(condicao: (props: PropsLanding) => boolean, limite: number): Promise<Landing[]> {
    return Promise.resolve(
      this.todas()
        .filter(condicao)
        .slice(0, limite)
        .map((props) => Landing.reconstituir(clonar(props))),
    );
  }
}

function clonar(props: PropsLanding): PropsLanding {
  return { ...props, dados: structuredClone(props.dados) };
}

export class PublicacoesLandingMemoria implements PublicacaoLandingRepositorio {
  readonly publicacoes: PublicacaoLanding[] = [];

  inserir(publicacao: PublicacaoLanding): Promise<void> {
    this.publicacoes.push(publicacao);
    return Promise.resolve();
  }

  listarDaLanding(landingId: string): Promise<PublicacaoLanding[]> {
    return Promise.resolve(
      this.publicacoes
        .filter((publicacao) => publicacao.landingId === landingId)
        .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime()),
    );
  }

  async ultimoPublicador(landingId: string): Promise<string | null> {
    const [ultima] = await this.listarDaLanding(landingId);
    return ultima?.criadoPorUsuarioId ?? null;
  }
}

export class PrecosLandingMemoria implements PrecoLandingRepositorio {
  readonly precos = new Map<PrazoLanding, PrecoLanding>();

  definir(prazo: PrazoLanding, centavos: bigint): void {
    this.precos.set(prazo, {
      prazoHoras: prazo,
      preco: Dinheiro.deCentavos(centavos),
      atualizadoEm: new Date(0),
      atualizadoPorUsuarioId: null,
    });
  }

  listar(): Promise<PrecoLanding[]> {
    return Promise.resolve([...this.precos.values()].sort((a, b) => a.prazoHoras - b.prazoHoras));
  }

  buscar(prazo: PrazoLanding): Promise<PrecoLanding | null> {
    return Promise.resolve(this.precos.get(prazo) ?? null);
  }

  salvar(preco: PrecoLanding): Promise<void> {
    this.precos.set(preco.prazoHoras, preco);
    return Promise.resolve();
  }

  remover(prazo: PrazoLanding): Promise<void> {
    this.precos.delete(prazo);
    return Promise.resolve();
  }
}

export class ImagensLandingMemoria implements ImagemLandingRepositorio {
  readonly imagens = new Map<string, ImagemLanding>();
  erroInserir: Error | null = null;

  inserir(imagem: ImagemLanding): Promise<void> {
    if (this.erroInserir !== null) return Promise.reject(this.erroInserir);
    this.imagens.set(imagem.id, { ...imagem });
    return Promise.resolve();
  }

  buscar(landingId: string, imagemId: string): Promise<ImagemLanding | null> {
    const imagem = this.imagens.get(imagemId);
    return Promise.resolve(imagem?.landingId === landingId ? { ...imagem } : null);
  }

  listarDaLanding(landingId: string): Promise<ImagemLanding[]> {
    return this.listarDasLandings([landingId]);
  }

  listarDasLandings(landingIds: readonly string[]): Promise<ImagemLanding[]> {
    return Promise.resolve(
      [...this.imagens.values()]
        .filter((imagem) => landingIds.includes(imagem.landingId))
        .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime()),
    );
  }

  contar(landingId: string, uso: UsoImagemLanding): Promise<number> {
    return Promise.resolve(
      [...this.imagens.values()].filter(
        (imagem) => imagem.landingId === landingId && imagem.uso === uso,
      ).length,
    );
  }

  remover(ids: readonly string[]): Promise<void> {
    for (const id of ids) this.imagens.delete(id);
    return Promise.resolve();
  }
}

/** S3 em memória (`ArmazenamentoObjetos` da 001). */
export class ArmazenamentoMemoria implements ArmazenamentoObjetos {
  readonly objetos = new Map<string, ObjetoArmazenado>();
  readonly removidos: string[] = [];
  erroGravar: Error | null = null;
  erroLer: Error | null = null;
  erroRemover: Error | null = null;

  gravar(chave: string, objeto: ObjetoArmazenado): Promise<void> {
    if (this.erroGravar !== null) return Promise.reject(this.erroGravar);
    this.objetos.set(chave, objeto);
    return Promise.resolve();
  }

  ler(chave: string): Promise<ObjetoArmazenado | null> {
    if (this.erroLer !== null) return Promise.reject(this.erroLer);
    return Promise.resolve(this.objetos.get(chave) ?? null);
  }

  remover(chave: string): Promise<void> {
    if (this.erroRemover !== null) return Promise.reject(this.erroRemover);
    this.removidos.push(chave);
    this.objetos.delete(chave);
    return Promise.resolve();
  }
}

/** Processador falso: aceita qualquer conteúdo ou devolve o erro configurado. */
export class ProcessadorImagemFalso implements ProcessadorImagemPorta {
  erro: ErroDominio | null = null;
  readonly processadas: Buffer[] = [];

  processar(conteudo: Buffer): Promise<ImagemProcessada> {
    if (this.erro !== null) return Promise.reject(this.erro);
    this.processadas.push(conteudo);
    return Promise.resolve({
      conteudo: Buffer.from(`webp:${conteudo.toString()}`),
      largura: 512,
      altura: 256,
    });
  }
}

export class CarteiraLandingsFalsa implements CarteiraLandingsPorta {
  readonly cobrancas: CobrancaLanding[] = [];
  /** Saldo disponível; abaixo do preço responde `CARTEIRA_SALDO_INSUFICIENTE`. */
  saldoCentavos = 100_000n;

  cobrar(cobranca: CobrancaLanding): Promise<void> {
    if (cobranca.valor.centavos > this.saldoCentavos) {
      return Promise.reject(
        new ErroDominio({
          codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
          tipo: 'REGRA_NEGOCIO',
          mensagemUsuario: 'Saldo insuficiente.',
          extensoes: { faltaCentavos: Number(cobranca.valor.centavos - this.saldoCentavos) },
        }),
      );
    }
    this.saldoCentavos -= cobranca.valor.centavos;
    this.cobrancas.push(cobranca);
    return Promise.resolve();
  }
}

export class AgendadorLandingsMemoria implements AgendadorLandingsPorta {
  readonly vencimentos: { landingId: string; venceEm: Date }[] = [];
  readonly avisos: { landingId: string; venceEm: Date; avisarEm: Date }[] = [];

  agendarVencimento(landingId: string, venceEm: Date): Promise<void> {
    this.vencimentos.push({ landingId, venceEm });
    return Promise.resolve();
  }

  agendarAviso(landingId: string, venceEm: Date, avisarEm: Date): Promise<void> {
    this.avisos.push({ landingId, venceEm, avisarEm });
    return Promise.resolve();
  }
}

export class NotificadorLandingsMemoria implements NotificadorLandingsPorta {
  readonly avisos: AvisoVencimentoLanding[] = [];

  avisarPertoDeVencer(aviso: AvisoVencimentoLanding): Promise<void> {
    this.avisos.push(aviso);
    return Promise.resolve();
  }
}

export class TokensPreviaMemoria implements TokenPreviaPorta {
  readonly tokens = new Map<
    string,
    { landingId: string; slug: string; validadeSegundos: number }
  >();
  private contador = 0;

  gerar(landingId: string, slug: string, validadeSegundos: number): Promise<string> {
    this.contador += 1;
    const token = `token-${String(this.contador)}`;
    this.tokens.set(token, { landingId, slug, validadeSegundos });
    return Promise.resolve(token);
  }

  validar(token: string, slug: string): Promise<string | null> {
    const guardado = this.tokens.get(token);
    return Promise.resolve(guardado?.slug === slug ? guardado.landingId : null);
  }

  expirar(token: string): void {
    this.tokens.delete(token);
  }
}

export class SituacaoOrganizacaoFalsa implements OrganizacaoSituacaoPorta {
  readonly bloqueadas = new Set<string>();

  estaBloqueada(organizacaoId: string): Promise<boolean> {
    return Promise.resolve(this.bloqueadas.has(organizacaoId));
  }
}

/** Todos os casos de uso de landings ligados a falsos em memória. */
export function montarLandings(mudancas: Partial<OpcoesLandings> = {}) {
  const opcoes = opcoesLandings(mudancas);
  const relogio = new RelogioFalso(new Date('2026-12-07T12:00:00.000Z'));
  const geradorId = new GeradorIdSequencial();
  const transacao = new TransacaoFalsa();
  const auditoria = new AuditoriaMemoria();
  const landings = new LandingsMemoria();
  const publicacoes = new PublicacoesLandingMemoria();
  const precos = new PrecosLandingMemoria();
  const imagens = new ImagensLandingMemoria();
  const armazenamento = new ArmazenamentoMemoria();
  const processador = new ProcessadorImagemFalso();
  const carteira = new CarteiraLandingsFalsa();
  const agendador = new AgendadorLandingsMemoria();
  const notificador = new NotificadorLandingsMemoria();
  const tokens = new TokensPreviaMemoria();
  const situacao = new SituacaoOrganizacaoFalsa();
  const logger = loggerMemoria();

  precos.definir(24, 1500n);
  precos.definir(48, 2000n);
  precos.definir(72, 2500n);

  const montador = new MontadorLandings(imagens, opcoes, relogio);
  const objetos = new ObjetosLanding(landings, imagens, armazenamento, transacao, logger);
  const publicacaoPaga = new PublicacaoPaga(
    landings,
    publicacoes,
    precos,
    carteira,
    agendador,
    auditoria,
    transacao,
    geradorId,
    relogio,
    opcoes,
    montador,
  );
  const vencer = new VencerLandingCasoDeUso(landings, transacao, relogio);
  const avisar = new AvisarVencimentoLandingCasoDeUso(
    landings,
    publicacoes,
    notificador,
    transacao,
    relogio,
    opcoes,
  );

  return {
    opcoes,
    relogio,
    transacao,
    auditoria,
    landings,
    publicacoes,
    precos,
    imagens,
    armazenamento,
    processador,
    carteira,
    agendador,
    notificador,
    tokens,
    situacao,
    logger,
    montador,
    objetos,
    criar: new CriarLandingCasoDeUso(landings, transacao, geradorId, relogio, opcoes, montador),
    atualizar: new AtualizarLandingCasoDeUso(landings, imagens, transacao, relogio, montador),
    obter: new ObterLandingCasoDeUso(landings, montador),
    listar: new ListarLandingsCasoDeUso(landings, relogio, montador),
    verificarSlug: new VerificarSlugCasoDeUso(landings),
    textosLegais: new ObterTextosLegaisPadraoCasoDeUso(landings),
    modelos: new ListarModelosLandingCasoDeUso(),
    listarPrecos: new ListarPrecosLandingCasoDeUso(precos),
    definirPreco: new DefinirPrecoLandingCasoDeUso(precos, auditoria, transacao, relogio),
    enviarImagem: new EnviarImagemLandingCasoDeUso(
      landings,
      imagens,
      processador,
      armazenamento,
      transacao,
      geradorId,
      relogio,
      opcoes,
      objetos,
    ),
    removerImagem: new RemoverImagemLandingCasoDeUso(
      landings,
      imagens,
      transacao,
      relogio,
      objetos,
    ),
    conteudoImagem: new ObterConteudoImagemCasoDeUso(landings, imagens, armazenamento),
    listarPublicacoes: new ListarPublicacoesCasoDeUso(landings, publicacoes),
    previa: new GerarPreviaLandingCasoDeUso(landings, tokens, relogio, opcoes),
    publicar: new PublicarLandingCasoDeUso(publicacaoPaga),
    renovar: new RenovarLandingCasoDeUso(publicacaoPaga, opcoes),
    excluir: new ExcluirLandingCasoDeUso(landings, auditoria, transacao, relogio, objetos),
    vencer,
    avisar,
    varrer: new VarrerLandingsCasoDeUso(landings, relogio, opcoes, vencer, avisar, logger),
    apagarVencidas: new ApagarLandingsVencidasCasoDeUso(
      landings,
      transacao,
      relogio,
      opcoes,
      objetos,
      logger,
    ),
    retirar: new RetirarLandingCasoDeUso(landings, auditoria, transacao, relogio, montador),
    listarPlataforma: new ListarLandingsPlataformaCasoDeUso(landings, relogio, montador),
    obterPlataforma: new ObterLandingPlataformaCasoDeUso(landings, publicacoes, montador),
    contarDaOrganizacao: new ContarLandingsDaOrganizacaoCasoDeUso(landings),
    resolver: new ResolverLandingPublicaCasoDeUso(landings, imagens, tokens, situacao, relogio),
  };
}

export type KitLandings = ReturnType<typeof montarLandings>;

/** Cria uma landing pelo caso de uso (completa por padrão, pronta para publicar). */
export function criarLanding(
  kit: KitLandings,
  mudancas: { nome?: string; slug?: string; completa?: boolean; organizacaoId?: string } = {},
) {
  return kit.criar.executar({
    organizacaoId: mudancas.organizacaoId ?? ORGANIZACAO_ID,
    usuarioId: USUARIO_ID,
    nome: mudancas.nome ?? 'Site Atlas',
    ...(mudancas.slug === undefined ? {} : { slug: mudancas.slug }),
    ...(mudancas.completa === false ? {} : { dados: dadosCompletos() }),
  });
}

/** Cria e publica (24 h por padrão). */
export async function publicarLanding(
  kit: KitLandings,
  prazoHoras: PrazoLanding = 24,
  slug?: string,
) {
  const criada = await criarLanding(kit, slug === undefined ? {} : { slug });
  return kit.publicar.executar({
    organizacaoId: ORGANIZACAO_ID,
    landingId: criada.dados.id,
    prazoHoras,
    cienteSemGarantia: true,
    usuarioId: USUARIO_ID,
    ip: '10.0.0.1',
    rastreio: 'req-1',
  });
}
