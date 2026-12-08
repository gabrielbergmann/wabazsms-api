import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { CarteiraModulo } from '../carteira/carteira.modulo';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';
import { OrganizacoesModulo } from '../organizacoes/organizacoes.modulo';
import { ContarLandingsDaOrganizacaoCasoDeUso } from './aplicacao/casos-de-uso/contar-landings-da-organizacao.caso-de-uso';
import { ApagarLandingsVencidasCasoDeUso } from './aplicacao/casos-de-uso/apagar-landings-vencidas.caso-de-uso';
import { AtualizarLandingCasoDeUso } from './aplicacao/casos-de-uso/atualizar-landing.caso-de-uso';
import { AvisarVencimentoLandingCasoDeUso } from './aplicacao/casos-de-uso/avisar-vencimento-landing.caso-de-uso';
import { CriarLandingCasoDeUso } from './aplicacao/casos-de-uso/criar-landing.caso-de-uso';
import { DefinirPrecoLandingCasoDeUso } from './aplicacao/casos-de-uso/definir-preco-landing.caso-de-uso';
import { EnviarImagemLandingCasoDeUso } from './aplicacao/casos-de-uso/enviar-imagem-landing.caso-de-uso';
import { ExcluirLandingCasoDeUso } from './aplicacao/casos-de-uso/excluir-landing.caso-de-uso';
import { GerarPreviaLandingCasoDeUso } from './aplicacao/casos-de-uso/gerar-previa-landing.caso-de-uso';
import { MontadorLandings } from './aplicacao/casos-de-uso/landing-visao';
import { ListarLandingsCasoDeUso } from './aplicacao/casos-de-uso/listar-landings.caso-de-uso';
import { ListarLandingsPlataformaCasoDeUso } from './aplicacao/casos-de-uso/listar-landings-plataforma.caso-de-uso';
import { ListarModelosLandingCasoDeUso } from './aplicacao/casos-de-uso/listar-modelos-landing.caso-de-uso';
import { ListarPrecosLandingCasoDeUso } from './aplicacao/casos-de-uso/listar-precos-landing.caso-de-uso';
import { ListarPublicacoesCasoDeUso } from './aplicacao/casos-de-uso/listar-publicacoes.caso-de-uso';
import { ObjetosLanding } from './aplicacao/casos-de-uso/objetos-landing';
import { ObterConteudoImagemCasoDeUso } from './aplicacao/casos-de-uso/obter-conteudo-imagem.caso-de-uso';
import { ObterLandingPlataformaCasoDeUso } from './aplicacao/casos-de-uso/obter-landing-plataforma.caso-de-uso';
import { ObterLandingCasoDeUso } from './aplicacao/casos-de-uso/obter-landing.caso-de-uso';
import { ObterTextosLegaisPadraoCasoDeUso } from './aplicacao/casos-de-uso/obter-textos-legais-padrao.caso-de-uso';
import { PublicacaoPaga } from './aplicacao/casos-de-uso/publicacao-paga';
import { PublicarLandingCasoDeUso } from './aplicacao/casos-de-uso/publicar-landing.caso-de-uso';
import { RemoverImagemLandingCasoDeUso } from './aplicacao/casos-de-uso/remover-imagem-landing.caso-de-uso';
import { RenovarLandingCasoDeUso } from './aplicacao/casos-de-uso/renovar-landing.caso-de-uso';
import { ResolverLandingPublicaCasoDeUso } from './aplicacao/casos-de-uso/resolver-landing-publica.caso-de-uso';
import { RetirarLandingCasoDeUso } from './aplicacao/casos-de-uso/retirar-landing.caso-de-uso';
import { VarrerLandingsCasoDeUso } from './aplicacao/casos-de-uso/varrer-landings.caso-de-uso';
import { VencerLandingCasoDeUso } from './aplicacao/casos-de-uso/vencer-landing.caso-de-uso';
import { VerificarSlugCasoDeUso } from './aplicacao/casos-de-uso/verificar-slug.caso-de-uso';
import { OPCOES_LANDINGS, type OpcoesLandings } from './aplicacao/opcoes-landings';
import { AGENDADOR_LANDINGS } from './aplicacao/portas/agendador-landings.porta';
import { CARTEIRA_LANDINGS } from './aplicacao/portas/carteira-landings.porta';
import { IMAGEM_LANDING_REPOSITORIO } from './aplicacao/portas/imagem-landing.repositorio';
import { LANDING_REPOSITORIO } from './aplicacao/portas/landing.repositorio';
import { NOTIFICADOR_LANDINGS } from './aplicacao/portas/notificador-landings.porta';
import { ORGANIZACAO_SITUACAO } from './aplicacao/portas/organizacao-situacao.porta';
import { PRECO_LANDING_REPOSITORIO } from './aplicacao/portas/preco-landing.repositorio';
import { PROCESSADOR_IMAGEM } from './aplicacao/portas/processador-imagem.porta';
import { PUBLICACAO_LANDING_REPOSITORIO } from './aplicacao/portas/publicacao-landing.repositorio';
import { TOKEN_PREVIA } from './aplicacao/portas/token-previa.porta';
import { LandingPublicaControlador } from './apresentacao/landing-publica.controlador';
import { LandingsControlador } from './apresentacao/landings.controlador';
import { UploadImagemInterceptor } from './apresentacao/upload-imagem.interceptor';
import { CarteiraLandingsAdaptador } from './infraestrutura/adaptadores/carteira-landings.adaptador';
import { NotificadorLandingsAdaptador } from './infraestrutura/adaptadores/notificador-landings.adaptador';
import { OrganizacaoSituacaoAdaptador } from './infraestrutura/adaptadores/organizacao-situacao.adaptador';
import { AgendadorLandingsBullmq } from './infraestrutura/filas/agendador-landings.redis';
import {
  FILA_LANDINGS,
  OPCOES_FILAS_LANDINGS,
  type OpcoesFilasLandings,
} from './infraestrutura/filas/filas-landings';
import {
  AgendadorRotinasLandings,
  LandingsProcessador,
} from './infraestrutura/filas/landings.processadores';
import { LandingHostMiddleware } from './infraestrutura/http/landing-host.middleware';
import { SharpProcessadorImagem } from './infraestrutura/imagens/sharp-processador-imagem';
import { ImagemLandingRepositorioPrisma } from './infraestrutura/persistencia/imagem-landing.repositorio.prisma';
import { LandingRepositorioPrisma } from './infraestrutura/persistencia/landing.repositorio.prisma';
import { PrecoLandingRepositorioPrisma } from './infraestrutura/persistencia/preco-landing.repositorio.prisma';
import { PublicacaoLandingRepositorioPrisma } from './infraestrutura/persistencia/publicacao-landing.repositorio.prisma';
import { TokenPreviaRedis } from './infraestrutura/redis/token-previa.redis';

type Config = ConfigService<Ambiente, true>;

export function opcoesLandings(config: Config): OpcoesLandings {
  return {
    dominioBase: config.get('LANDING_DOMINIO_BASE', { infer: true }),
    protocolo: config.get('LANDING_URL_PROTOCOLO', { infer: true }),
    porta: config.get('LANDING_URL_PORTA', { infer: true }),
    previaValidadeSegundos: config.get('LANDING_PREVIA_VALIDADE_SEGUNDOS', { infer: true }),
    avisoAntecedenciaMs: config.get('LANDING_AVISO_ANTECEDENCIA_MS', { infer: true }),
    renovacaoJanelaDias: config.get('LANDING_RENOVACAO_JANELA_DIAS', { infer: true }),
    retencaoDias: config.get('LANDING_RETENCAO_DIAS', { infer: true }),
    maximoPorOrganizacao: config.get('LANDING_MAXIMO_POR_ORGANIZACAO', { infer: true }),
    imagemTamanhoMaximoBytes: config.get('IMAGEM_TAMANHO_MAXIMO_BYTES', { infer: true }),
    imagemDimensaoMaximaPixels: config.get('IMAGEM_DIMENSAO_MAXIMA_PIXELS', { infer: true }),
  };
}

function opcoesFilas(config: Config): OpcoesFilasLandings {
  return { varreduraMs: config.get('LANDING_VARREDURA_MS', { infer: true }) };
}

/**
 * Landings de verificação (spec 008). Exporta `DefinirPrecoLanding` e `RetirarLanding` para o
 * painel da plataforma (010) e o `LandingHostMiddleware`, que o `configurarAplicacao` registra
 * antes das rotas `/v1`.
 */
@Module({
  imports: [
    CarteiraModulo,
    OrganizacoesModulo,
    NotificacoesModulo,
    BullModule.registerQueue({ name: FILA_LANDINGS }),
  ],
  controllers: [LandingsControlador],
  providers: [
    { provide: OPCOES_LANDINGS, inject: [ConfigService], useFactory: opcoesLandings },
    { provide: OPCOES_FILAS_LANDINGS, inject: [ConfigService], useFactory: opcoesFilas },
    { provide: LANDING_REPOSITORIO, useClass: LandingRepositorioPrisma },
    { provide: IMAGEM_LANDING_REPOSITORIO, useClass: ImagemLandingRepositorioPrisma },
    { provide: PUBLICACAO_LANDING_REPOSITORIO, useClass: PublicacaoLandingRepositorioPrisma },
    { provide: PRECO_LANDING_REPOSITORIO, useClass: PrecoLandingRepositorioPrisma },
    { provide: PROCESSADOR_IMAGEM, useClass: SharpProcessadorImagem },
    { provide: CARTEIRA_LANDINGS, useClass: CarteiraLandingsAdaptador },
    { provide: TOKEN_PREVIA, useClass: TokenPreviaRedis },
    { provide: ORGANIZACAO_SITUACAO, useClass: OrganizacaoSituacaoAdaptador },
    { provide: NOTIFICADOR_LANDINGS, useClass: NotificadorLandingsAdaptador },
    { provide: AGENDADOR_LANDINGS, useClass: AgendadorLandingsBullmq },
    MontadorLandings,
    ObjetosLanding,
    PublicacaoPaga,
    CriarLandingCasoDeUso,
    AtualizarLandingCasoDeUso,
    ObterLandingCasoDeUso,
    ListarLandingsCasoDeUso,
    VerificarSlugCasoDeUso,
    ObterTextosLegaisPadraoCasoDeUso,
    ListarModelosLandingCasoDeUso,
    ListarPrecosLandingCasoDeUso,
    DefinirPrecoLandingCasoDeUso,
    EnviarImagemLandingCasoDeUso,
    RemoverImagemLandingCasoDeUso,
    ObterConteudoImagemCasoDeUso,
    ListarPublicacoesCasoDeUso,
    GerarPreviaLandingCasoDeUso,
    PublicarLandingCasoDeUso,
    RenovarLandingCasoDeUso,
    ExcluirLandingCasoDeUso,
    VencerLandingCasoDeUso,
    AvisarVencimentoLandingCasoDeUso,
    VarrerLandingsCasoDeUso,
    ApagarLandingsVencidasCasoDeUso,
    RetirarLandingCasoDeUso,
    ListarLandingsPlataformaCasoDeUso,
    ObterLandingPlataformaCasoDeUso,
    ContarLandingsDaOrganizacaoCasoDeUso,
    ResolverLandingPublicaCasoDeUso,
    UploadImagemInterceptor,
    LandingPublicaControlador,
    LandingHostMiddleware,
    AgendadorRotinasLandings,
    LandingsProcessador,
  ],
  exports: [
    DefinirPrecoLandingCasoDeUso,
    ListarPrecosLandingCasoDeUso,
    RetirarLandingCasoDeUso,
    // Plataforma (spec 010).
    ListarLandingsPlataformaCasoDeUso,
    ObterLandingPlataformaCasoDeUso,
    ContarLandingsDaOrganizacaoCasoDeUso,
    LandingHostMiddleware,
  ],
})
export class LandingsModulo {}
