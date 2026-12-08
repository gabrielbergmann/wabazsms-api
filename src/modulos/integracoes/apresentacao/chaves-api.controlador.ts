import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { CriarChaveApiCasoDeUso } from '../aplicacao/casos-de-uso/criar-chave-api.caso-de-uso';
import { ListarChavesApiCasoDeUso } from '../aplicacao/casos-de-uso/listar-chaves-api.caso-de-uso';
import { RevogarChaveApiCasoDeUso } from '../aplicacao/casos-de-uso/revogar-chave-api.caso-de-uso';
import {
  type ChaveApiCriadaResposta,
  type ChaveApiResposta,
  type CriarChaveApiEntrada,
  chaveApiCriadaEsquema,
  chaveApiRespostaEsquema,
  criarChaveApiEsquema,
  type IdEntrada,
  idEsquema,
  type ListaChavesApiResposta,
  listaChavesApiEsquema,
} from './integracoes.esquemas';
import { organizacaoAtiva, paraChaveApi, paraChaveApiCriada, rastreioDaSessao } from './mapeadores';
import { RespostasErro } from './respostas-erro.decorator';

/** Chaves de API da organização ativa (spec 009, RF01 a RF04): só o Admin. */
@ApiTags('integracoes')
@Controller('integracoes/chaves-api')
@ExigePermissao('integracoes:gerenciar')
export class ChavesApiControlador {
  constructor(
    private readonly criarChave: CriarChaveApiCasoDeUso,
    private readonly listarChaves: ListarChavesApiCasoDeUso,
    private readonly revogarChave: RevogarChaveApiCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listarChavesApi', summary: 'Chaves de API da organização' })
  @ApiResponse({ status: 200, standardSchema: listaChavesApiEsquema })
  async listar(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<ListaChavesApiResposta> {
    const chaves = await this.listarChaves.executar({ organizacaoId: organizacaoAtiva(usuario) });
    return { itens: chaves.map(paraChaveApi) };
  }

  @Post()
  @ApiOperation({
    operationId: 'criarChaveApi',
    summary: 'Cria uma chave de API (a chave completa aparece só nesta resposta)',
  })
  @ApiResponse({ status: 201, standardSchema: chaveApiCriadaEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA', 'API_IPS_INVALIDOS', 'API_LIMITE_CHAVES')
  async criar(
    @Body({ schema: criarChaveApiEsquema }) corpo: CriarChaveApiEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ChaveApiCriadaResposta> {
    const criada = await this.criarChave.executar({
      organizacaoId: organizacaoAtiva(usuario),
      usuarioId: usuario.usuarioId,
      nome: corpo.nome,
      escopos: corpo.escopos,
      ipsPermitidos: corpo.ipsPermitidos ?? [],
      ...rastreioDaSessao(usuario),
    });
    return paraChaveApiCriada(criada);
  }

  @Post(':id/revogar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'revogarChaveApi', summary: 'Revoga a chave de vez' })
  @ApiResponse({ status: 200, standardSchema: chaveApiRespostaEsquema })
  @RespostasErro('API_CHAVE_NAO_ENCONTRADA')
  async revogar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ChaveApiResposta> {
    const visao = await this.revogarChave.executar({
      organizacaoId: organizacaoAtiva(usuario),
      chaveId: parametros.id,
      usuarioId: usuario.usuarioId,
      ...rastreioDaSessao(usuario),
    });
    return paraChaveApi(visao);
  }
}
