import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { ApenasSessao } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { ConectarBmsCasoDeUso } from '../aplicacao/casos-de-uso/conectar-bms.caso-de-uso';
import { DesconectarBmCasoDeUso } from '../aplicacao/casos-de-uso/desconectar-bm.caso-de-uso';
import { IniciarConexaoMetaCasoDeUso } from '../aplicacao/casos-de-uso/iniciar-conexao-meta.caso-de-uso';
import { ListarAtivacoesWabaCasoDeUso } from '../aplicacao/casos-de-uso/listar-ativacoes-waba.caso-de-uso';
import { ListarBmsCasoDeUso } from '../aplicacao/casos-de-uso/listar-bms.caso-de-uso';
import { ListarNumerosWabaCasoDeUso } from '../aplicacao/casos-de-uso/listar-numeros-waba.caso-de-uso';
import { ListarWabasCasoDeUso } from '../aplicacao/casos-de-uso/listar-wabas.caso-de-uso';
import { ObterAtivacaoWabaCasoDeUso } from '../aplicacao/casos-de-uso/obter-ativacao-waba.caso-de-uso';
import { ObterBmCasoDeUso } from '../aplicacao/casos-de-uso/obter-bm.caso-de-uso';
import { ObterConfiguracaoMetaCasoDeUso } from '../aplicacao/casos-de-uso/obter-configuracao-meta.caso-de-uso';
import { SolicitarSincronizacaoBmCasoDeUso } from '../aplicacao/casos-de-uso/solicitar-sincronizacao-bm.caso-de-uso';
import { VerPinAtivacaoCasoDeUso } from '../aplicacao/casos-de-uso/ver-pin-ativacao.caso-de-uso';
import { organizacaoAtiva, paraAtivacao, paraBm, paraNumero, paraWaba } from './mapeadores';
import {
  type AtivacaoResposta,
  ativacaoEsquema,
  type BmDesconectadaResposta,
  type BmDetalheResposta,
  bmDesconectadaEsquema,
  bmDetalheEsquema,
  type ConectarBmsEntrada,
  type ConexaoMetaResposta,
  type ConfiguracaoMetaResposta,
  conectarBmsEsquema,
  conexaoMetaEsquema,
  configuracaoMetaEsquema,
  type IdRecursoEntrada,
  idRecursoEsquema,
  type InicioConexaoMetaResposta,
  inicioConexaoMetaEsquema,
  type ListaBmsResposta,
  type ListaNumerosResposta,
  type ListarAtivacoesEntrada,
  type ListarWabasEntrada,
  type ListaWabasResposta,
  listaBmsEsquema,
  listaNumerosEsquema,
  listarAtivacoesEsquema,
  listarWabasEsquema,
  listaWabasEsquema,
  type PaginaAtivacoesResposta,
  type PinAtivacaoResposta,
  paginaAtivacoesEsquema,
  pinAtivacaoEsquema,
  type SincronizacaoSolicitadaResposta,
  sincronizacaoSolicitadaEsquema,
} from './meta.esquemas';

/** BMs, WABAs, números e ativações da organização ativa (spec 007, RF01 a RF24). */
@ApiTags('meta')
@Controller('meta')
export class MetaControlador {
  constructor(
    private readonly obterConfiguracao: ObterConfiguracaoMetaCasoDeUso,
    private readonly iniciarConexao: IniciarConexaoMetaCasoDeUso,
    private readonly conectarBms: ConectarBmsCasoDeUso,
    private readonly listarBms: ListarBmsCasoDeUso,
    private readonly obterBm: ObterBmCasoDeUso,
    private readonly solicitarSincronizacao: SolicitarSincronizacaoBmCasoDeUso,
    private readonly desconectarBm: DesconectarBmCasoDeUso,
    private readonly listarWabas: ListarWabasCasoDeUso,
    private readonly listarNumeros: ListarNumerosWabaCasoDeUso,
    private readonly listarAtivacoes: ListarAtivacoesWabaCasoDeUso,
    private readonly obterAtivacao: ObterAtivacaoWabaCasoDeUso,
    private readonly verPin: VerPinAtivacaoCasoDeUso,
  ) {}

  @Get('configuracao')
  @ApenasSessao()
  @ApiOperation({
    operationId: 'obterConfiguracaoMeta',
    summary: 'Diz se a integração com a Meta está ativa',
  })
  @ApiResponse({ status: 200, standardSchema: configuracaoMetaEsquema })
  configuracao(): ConfiguracaoMetaResposta {
    return this.obterConfiguracao.executar();
  }

  @Post('conexoes/inicio')
  @ExigePermissao('meta:gerenciar')
  @LimitarRequisicoes('meta')
  @ApiOperation({
    operationId: 'iniciarConexaoMeta',
    summary: 'Começa o login da Meta e devolve a URL para abrir',
  })
  @ApiResponse({ status: 201, standardSchema: inicioConexaoMetaEsquema })
  async iniciar(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<InicioConexaoMetaResposta> {
    return this.iniciarConexao.executar({
      organizacaoId: organizacaoAtiva(usuario),
      usuarioId: usuario.usuarioId,
    });
  }

  @Post('conexoes')
  @ExigePermissao('meta:gerenciar')
  @LimitarRequisicoes('meta')
  @ApiOperation({
    operationId: 'conectarBmsMeta',
    summary: 'Conecta ou reconecta as BMs marcadas no login da Meta',
  })
  @ApiResponse({ status: 201, standardSchema: conexaoMetaEsquema })
  async conectar(
    @Body({ schema: conectarBmsEsquema }) corpo: ConectarBmsEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ConexaoMetaResposta> {
    const resultado = await this.conectarBms.executar({
      organizacaoId: organizacaoAtiva(usuario),
      usuarioId: usuario.usuarioId,
      codigo: corpo.codigo,
      estado: corpo.estado,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return {
      conexoes: resultado.conexoes.map((conexao) => ({
        ...conexao,
        bm: paraBm(conexao.bm),
        wabas: conexao.wabas.map(paraWaba),
      })),
      contasIgnoradas: resultado.contasIgnoradas,
    };
  }

  @Get('bms')
  @ExigePermissao('meta:ler')
  @ApiOperation({ operationId: 'listarBmsMeta', summary: 'BMs conectadas da organização' })
  @ApiResponse({ status: 200, standardSchema: listaBmsEsquema })
  async listarBmsDaOrganizacao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ListaBmsResposta> {
    const bms = await this.listarBms.executar({ organizacaoId: organizacaoAtiva(usuario) });
    return { itens: bms.map(paraBm) };
  }

  @Get('bms/:id')
  @ExigePermissao('meta:ler')
  @ApiOperation({ operationId: 'obterBmMeta', summary: 'Uma BM com as WABAs' })
  @ApiResponse({ status: 200, standardSchema: bmDetalheEsquema })
  async obterBmDaOrganizacao(
    @Param({ schema: idRecursoEsquema }) parametros: IdRecursoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<BmDetalheResposta> {
    const { wabas, ...bm } = await this.obterBm.executar({
      organizacaoId: organizacaoAtiva(usuario),
      bmId: parametros.id,
    });
    return { ...paraBm(bm), wabas: wabas.map(paraWaba) };
  }

  @Post('bms/:id/sincronizar')
  @HttpCode(HttpStatus.ACCEPTED)
  @ExigePermissao('meta:ler')
  @LimitarRequisicoes('meta')
  @ApiOperation({
    operationId: 'sincronizarBmMeta',
    summary: 'Pede a leitura da BM, das WABAs e dos números na Meta',
  })
  @ApiResponse({ status: 202, standardSchema: sincronizacaoSolicitadaEsquema })
  async sincronizar(
    @Param({ schema: idRecursoEsquema }) parametros: IdRecursoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<SincronizacaoSolicitadaResposta> {
    const { sincronizacaoSolicitadaEm } = await this.solicitarSincronizacao.executar({
      organizacaoId: organizacaoAtiva(usuario),
      bmId: parametros.id,
    });
    return { sincronizacaoSolicitadaEm: sincronizacaoSolicitadaEm.toISOString() };
  }

  @Delete('bms/:id')
  @ExigePermissao('meta:gerenciar')
  @ApiOperation({
    operationId: 'desconectarBmMeta',
    summary: 'Desconecta a BM e apaga o token guardado',
  })
  @ApiResponse({ status: 200, standardSchema: bmDesconectadaEsquema })
  async desconectar(
    @Param({ schema: idRecursoEsquema }) parametros: IdRecursoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<BmDesconectadaResposta> {
    const resultado = await this.desconectarBm.executar({
      organizacaoId: organizacaoAtiva(usuario),
      bmId: parametros.id,
      usuarioId: usuario.usuarioId,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return { desconectadaEm: resultado.desconectadaEm.toISOString(), aviso: resultado.aviso };
  }

  @Get('wabas')
  @ExigePermissao('meta:ler')
  @ApiOperation({ operationId: 'listarWabasMeta', summary: 'WABAs da organização' })
  @ApiResponse({ status: 200, standardSchema: listaWabasEsquema })
  async listarWabasDaOrganizacao(
    @Query({ schema: listarWabasEsquema }) consulta: ListarWabasEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ListaWabasResposta> {
    const wabas = await this.listarWabas.executar({
      organizacaoId: organizacaoAtiva(usuario),
      ...(consulta.disponivelParaAtivacao === undefined
        ? {}
        : { disponivelParaAtivacao: consulta.disponivelParaAtivacao }),
    });
    return { itens: wabas.map(paraWaba) };
  }

  @Get('wabas/:id/numeros')
  @ExigePermissao('meta:ler')
  @ApiOperation({ operationId: 'listarNumerosWabaMeta', summary: 'Números de uma WABA' })
  @ApiResponse({ status: 200, standardSchema: listaNumerosEsquema })
  async listarNumerosDaWaba(
    @Param({ schema: idRecursoEsquema }) parametros: IdRecursoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ListaNumerosResposta> {
    const numeros = await this.listarNumeros.executar({
      organizacaoId: organizacaoAtiva(usuario),
      wabaId: parametros.id,
    });
    return { itens: numeros.map(paraNumero) };
  }

  @Get('ativacoes')
  @ExigePermissao('meta:ler')
  @ApiOperation({
    operationId: 'listarAtivacoesWaba',
    summary: 'Ativações de número na WABA, paginadas',
  })
  @ApiResponse({ status: 200, standardSchema: paginaAtivacoesEsquema })
  async listarAtivacoesDaOrganizacao(
    @Query({ schema: listarAtivacoesEsquema }) consulta: ListarAtivacoesEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaAtivacoesResposta> {
    const pagina = await this.listarAtivacoes.executar({
      organizacaoId: organizacaoAtiva(usuario),
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.pedidoId === undefined ? {} : { pedidoId: consulta.pedidoId }),
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
    });
    return { ...pagina, itens: pagina.itens.map(paraAtivacao) };
  }

  @Get('ativacoes/:id')
  @ExigePermissao('meta:ler')
  @ApiOperation({ operationId: 'obterAtivacaoWaba', summary: 'Uma ativação com as etapas' })
  @ApiResponse({ status: 200, standardSchema: ativacaoEsquema })
  async obterAtivacaoDaOrganizacao(
    @Param({ schema: idRecursoEsquema }) parametros: IdRecursoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<AtivacaoResposta> {
    const ativacao = await this.obterAtivacao.executar({
      organizacaoId: organizacaoAtiva(usuario),
      ativacaoId: parametros.id,
    });
    return paraAtivacao(ativacao);
  }

  @Get('ativacoes/:id/pin')
  @ExigePermissao('meta:gerenciar')
  @ApiOperation({
    operationId: 'verPinAtivacaoWaba',
    summary: 'PIN de seis dígitos usado no registro do número',
  })
  @ApiResponse({ status: 200, standardSchema: pinAtivacaoEsquema })
  async pin(
    @Param({ schema: idRecursoEsquema }) parametros: IdRecursoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PinAtivacaoResposta> {
    return this.verPin.executar({
      organizacaoId: organizacaoAtiva(usuario),
      ativacaoId: parametros.id,
      usuarioId: usuario.usuarioId,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
  }
}
