import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { ExigeContaVerificada } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { erroValidacaoDosProblemas } from '../../../compartilhado/apresentacao/erros/pipe-validacao';
import { Idempotente } from '../../../compartilhado/apresentacao/idempotencia/idempotente.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { AtualizarLandingCasoDeUso } from '../aplicacao/casos-de-uso/atualizar-landing.caso-de-uso';
import { CriarLandingCasoDeUso } from '../aplicacao/casos-de-uso/criar-landing.caso-de-uso';
import { EnviarImagemLandingCasoDeUso } from '../aplicacao/casos-de-uso/enviar-imagem-landing.caso-de-uso';
import { ExcluirLandingCasoDeUso } from '../aplicacao/casos-de-uso/excluir-landing.caso-de-uso';
import { GerarPreviaLandingCasoDeUso } from '../aplicacao/casos-de-uso/gerar-previa-landing.caso-de-uso';
import { ListarLandingsCasoDeUso } from '../aplicacao/casos-de-uso/listar-landings.caso-de-uso';
import { ListarModelosLandingCasoDeUso } from '../aplicacao/casos-de-uso/listar-modelos-landing.caso-de-uso';
import { ListarPrecosLandingCasoDeUso } from '../aplicacao/casos-de-uso/listar-precos-landing.caso-de-uso';
import { ListarPublicacoesCasoDeUso } from '../aplicacao/casos-de-uso/listar-publicacoes.caso-de-uso';
import { ObterConteudoImagemCasoDeUso } from '../aplicacao/casos-de-uso/obter-conteudo-imagem.caso-de-uso';
import { ObterLandingCasoDeUso } from '../aplicacao/casos-de-uso/obter-landing.caso-de-uso';
import { ObterTextosLegaisPadraoCasoDeUso } from '../aplicacao/casos-de-uso/obter-textos-legais-padrao.caso-de-uso';
import { PublicarLandingCasoDeUso } from '../aplicacao/casos-de-uso/publicar-landing.caso-de-uso';
import { RemoverImagemLandingCasoDeUso } from '../aplicacao/casos-de-uso/remover-imagem-landing.caso-de-uso';
import { RenovarLandingCasoDeUso } from '../aplicacao/casos-de-uso/renovar-landing.caso-de-uso';
import { VerificarSlugCasoDeUso } from '../aplicacao/casos-de-uso/verificar-slug.caso-de-uso';
import { USOS_IMAGEM_LANDING } from '../dominio/imagem-landing';
import {
  type AtualizarLandingEntrada,
  atualizarLandingEsquema,
  type CatalogoVisualResposta,
  catalogoVisualEsquema,
  type CriarLandingEntrada,
  criarLandingEsquema,
  type DisponibilidadeSlugResposta,
  disponibilidadeSlugEsquema,
  enviarImagemEsquema,
  type IdImagemLandingEntrada,
  type IdLandingEntrada,
  idImagemLandingEsquema,
  idLandingEsquema,
  type ImagemLandingResposta,
  imagemLandingRespostaEsquema,
  type LandingResposta,
  landingRespostaEsquema,
  type ListarLandingsEntrada,
  listarLandingsEsquema,
  type PaginaLandingsResposta,
  type PrecosLandingResposta,
  type PreviaLandingResposta,
  type PublicacoesLandingResposta,
  type PublicarLandingEntrada,
  paginaLandingsEsquema,
  precosLandingEsquema,
  previaLandingEsquema,
  publicacoesLandingEsquema,
  publicarLandingEsquema,
  type RenovarLandingEntrada,
  type ResultadoPublicacaoResposta,
  renovarLandingEsquema,
  resultadoPublicacaoEsquema,
  type TextosLegaisResposta,
  textosLegaisEsquema,
  type VerificarSlugEntrada,
  verificarSlugEsquema,
} from './landings.esquemas';
import {
  organizacaoAtiva,
  paraImagemResposta,
  paraLandingResposta,
  paraPaginaLandings,
  paraPrecosResposta,
  paraPublicacaoResposta,
  paraResultadoPublicacao,
} from './mapeadores';
import {
  type ArquivoEnviado,
  CAMPO_ARQUIVO,
  UploadImagemInterceptor,
} from './upload-imagem.interceptor';

/**
 * Landings de verificação da organização ativa (spec 008, Contratos). Permissão
 * `landings:gerenciar` (Admin e Operador); criar, enviar imagem, publicar e renovar exigem
 * e-mail confirmado e cadastro completo.
 */
@ApiTags('landings')
@Controller('landings')
export class LandingsControlador {
  constructor(
    private readonly listarModelos: ListarModelosLandingCasoDeUso,
    private readonly listarPrecos: ListarPrecosLandingCasoDeUso,
    private readonly verificarSlug: VerificarSlugCasoDeUso,
    private readonly listarLandings: ListarLandingsCasoDeUso,
    private readonly criarLanding: CriarLandingCasoDeUso,
    private readonly obterLanding: ObterLandingCasoDeUso,
    private readonly atualizarLanding: AtualizarLandingCasoDeUso,
    private readonly excluirLanding: ExcluirLandingCasoDeUso,
    private readonly textosLegais: ObterTextosLegaisPadraoCasoDeUso,
    private readonly enviarImagem: EnviarImagemLandingCasoDeUso,
    private readonly conteudoImagem: ObterConteudoImagemCasoDeUso,
    private readonly removerImagem: RemoverImagemLandingCasoDeUso,
    private readonly gerarPrevia: GerarPreviaLandingCasoDeUso,
    private readonly publicarLanding: PublicarLandingCasoDeUso,
    private readonly renovarLanding: RenovarLandingCasoDeUso,
    private readonly listarPublicacoes: ListarPublicacoesCasoDeUso,
  ) {}

  @Get('modelos')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'listarModelosLanding', summary: 'Modelos, cores e estilos' })
  @ApiResponse({ status: 200, standardSchema: catalogoVisualEsquema })
  modelos(): CatalogoVisualResposta {
    const catalogo = this.listarModelos.executar();
    return {
      modelos: [...catalogo.modelos],
      cores: [...catalogo.cores],
      estilos: [...catalogo.estilos],
    };
  }

  @Get('precos')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'listarPrecosLanding', summary: 'Preços vigentes por prazo' })
  @ApiResponse({ status: 200, standardSchema: precosLandingEsquema })
  async precos(): Promise<PrecosLandingResposta> {
    return paraPrecosResposta(await this.listarPrecos.executar());
  }

  @Get('verificar-slug')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'verificarSlugLanding', summary: 'Disponibilidade do endereço' })
  @ApiResponse({ status: 200, standardSchema: disponibilidadeSlugEsquema })
  verificar(
    @Query({ schema: verificarSlugEsquema }) consulta: VerificarSlugEntrada,
  ): Promise<DisponibilidadeSlugResposta> {
    return this.verificarSlug.executar(consulta.slug);
  }

  @Get()
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'listarLandings', summary: 'Landings da organização, paginadas' })
  @ApiResponse({ status: 200, standardSchema: paginaLandingsEsquema })
  async listar(
    @Query({ schema: listarLandingsEsquema }) consulta: ListarLandingsEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaLandingsResposta> {
    const pagina = await this.listarLandings.executar({
      organizacaoId: organizacaoAtiva(usuario),
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
    });
    return paraPaginaLandings(pagina);
  }

  @Post()
  @ExigePermissao('landings:gerenciar')
  @ExigeContaVerificada()
  @ApiOperation({ operationId: 'criarLanding', summary: 'Cria uma landing em rascunho' })
  @ApiResponse({ status: 201, standardSchema: landingRespostaEsquema })
  async criar(
    @Body({ schema: criarLandingEsquema }) corpo: CriarLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<LandingResposta> {
    const visao = await this.criarLanding.executar({
      organizacaoId: organizacaoAtiva(usuario),
      usuarioId: usuario.usuarioId,
      nome: corpo.nome,
      ...(corpo.slug === undefined ? {} : { slug: corpo.slug }),
      ...(corpo.dados === undefined ? {} : { dados: corpo.dados }),
    });
    return paraLandingResposta(visao);
  }

  @Get(':id')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'obterLanding', summary: 'Uma landing com as pendências' })
  @ApiResponse({ status: 200, standardSchema: landingRespostaEsquema })
  async obter(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<LandingResposta> {
    const visao = await this.obterLanding.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
    });
    return paraLandingResposta(visao);
  }

  @Patch(':id')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'atualizarLanding', summary: 'Salva nome, endereço ou seções' })
  @ApiResponse({ status: 200, standardSchema: landingRespostaEsquema })
  async atualizar(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @Body({ schema: atualizarLandingEsquema }) corpo: AtualizarLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<LandingResposta> {
    const visao = await this.atualizarLanding.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
      ...(corpo.nome === undefined ? {} : { nome: corpo.nome }),
      ...(corpo.slug === undefined ? {} : { slug: corpo.slug }),
      ...(corpo.dados === undefined ? {} : { dados: corpo.dados }),
    });
    return paraLandingResposta(visao);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'excluirLanding', summary: 'Exclui rascunho ou vencida' })
  @ApiResponse({ status: 204, description: 'Excluída.' })
  async excluir(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.excluirLanding.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
      usuarioId: usuario.usuarioId,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
  }

  @Get(':id/textos-legais-padrao')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({
    operationId: 'obterTextosLegaisPadraoLanding',
    summary: 'Política e Termos padrão com o nome da empresa (não grava)',
  })
  @ApiResponse({ status: 200, standardSchema: textosLegaisEsquema })
  textos(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<TextosLegaisResposta> {
    return this.textosLegais.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
    });
  }

  @Post(':id/imagens')
  @ExigePermissao('landings:gerenciar')
  @ExigeContaVerificada()
  @LimitarRequisicoes('landingImagens')
  @UseInterceptors(UploadImagemInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: [CAMPO_ARQUIVO, 'uso'],
      properties: {
        [CAMPO_ARQUIVO]: { type: 'string', format: 'binary' },
        uso: { type: 'string', enum: [...USOS_IMAGEM_LANDING] },
      },
    },
  })
  @ApiOperation({
    operationId: 'enviarImagemLanding',
    summary: 'Envia logotipo ou imagem de galeria (JPEG, PNG ou WebP, até 5 MB)',
  })
  @ApiResponse({ status: 201, standardSchema: imagemLandingRespostaEsquema })
  async enviar(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @Body() corpo: unknown,
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ImagemLandingResposta> {
    const campos = enviarImagemEsquema.safeParse(corpo);
    if (!campos.success) throw erroValidacaoDosProblemas(campos.error.issues);
    if (arquivo === undefined) {
      throw new ErroValidacao([
        { campo: CAMPO_ARQUIVO, mensagem: 'Envie a imagem no campo arquivo.' },
      ]);
    }
    const imagem = await this.enviarImagem.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
      uso: campos.data.uso,
      conteudo: arquivo.buffer,
    });
    return paraImagemResposta(imagem);
  }

  @Get(':id/imagens/:imagemId/conteudo')
  @ExigePermissao('landings:gerenciar')
  @Header('Cache-Control', 'private, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiProduces('image/webp')
  @ApiOperation({ operationId: 'obterConteudoImagemLanding', summary: 'Bytes WebP da imagem' })
  @ApiResponse({ status: 200, description: 'Imagem WebP.' })
  async conteudo(
    @Param({ schema: idImagemLandingEsquema }) parametros: IdImagemLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    const bytes = await this.conteudoImagem.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
      imagemId: parametros.imagemId,
    });
    return new StreamableFile(bytes, { type: 'image/webp', length: bytes.length });
  }

  @Delete(':id/imagens/:imagemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'removerImagemLanding', summary: 'Remove a imagem' })
  @ApiResponse({ status: 204, description: 'Removida.' })
  async remover(
    @Param({ schema: idImagemLandingEsquema }) parametros: IdImagemLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.removerImagem.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
      imagemId: parametros.imagemId,
    });
  }

  @Post(':id/previa')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'gerarPreviaLanding', summary: 'Endereço temporário da prévia' })
  @ApiResponse({ status: 201, standardSchema: previaLandingEsquema })
  async previa(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PreviaLandingResposta> {
    const previa = await this.gerarPrevia.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
    });
    return { url: previa.url, expiraEm: previa.expiraEm.toISOString() };
  }

  @Post(':id/publicar')
  @ExigePermissao('landings:gerenciar')
  @ExigeContaVerificada()
  @Idempotente()
  @LimitarRequisicoes('financeiro')
  @ApiOperation({ operationId: 'publicarLanding', summary: 'Publica cobrando o prazo escolhido' })
  @ApiResponse({ status: 201, standardSchema: resultadoPublicacaoEsquema })
  async publicar(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @Body({ schema: publicarLandingEsquema }) corpo: PublicarLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ResultadoPublicacaoResposta> {
    const resultado = await this.publicarLanding.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
      prazoHoras: corpo.prazoHoras,
      cienteSemGarantia: corpo.cienteSemGarantia,
      usuarioId: usuario.usuarioId,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return paraResultadoPublicacao(resultado);
  }

  @Post(':id/renovar')
  @ExigePermissao('landings:gerenciar')
  @ExigeContaVerificada()
  @Idempotente()
  @LimitarRequisicoes('financeiro')
  @ApiOperation({ operationId: 'renovarLanding', summary: 'Renova cobrando o prazo escolhido' })
  @ApiResponse({ status: 201, standardSchema: resultadoPublicacaoEsquema })
  async renovar(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @Body({ schema: renovarLandingEsquema }) corpo: RenovarLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ResultadoPublicacaoResposta> {
    const resultado = await this.renovarLanding.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
      prazoHoras: corpo.prazoHoras,
      usuarioId: usuario.usuarioId,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return paraResultadoPublicacao(resultado);
  }

  @Get(':id/publicacoes')
  @ExigePermissao('landings:gerenciar')
  @ApiOperation({ operationId: 'listarPublicacoesLanding', summary: 'Publicações pagas' })
  @ApiResponse({ status: 200, standardSchema: publicacoesLandingEsquema })
  async publicacoes(
    @Param({ schema: idLandingEsquema }) parametros: IdLandingEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PublicacoesLandingResposta> {
    const itens = await this.listarPublicacoes.executar({
      organizacaoId: organizacaoAtiva(usuario),
      landingId: parametros.id,
    });
    return { itens: itens.map(paraPublicacaoResposta) };
  }
}
