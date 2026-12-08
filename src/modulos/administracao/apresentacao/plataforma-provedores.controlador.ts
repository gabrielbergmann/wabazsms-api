import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { AtualizarProvedorPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/atualizar-provedor-plataforma.caso-de-uso';
import { GravarCredenciaisProvedorCasoDeUso } from '../aplicacao/casos-de-uso/gravar-credenciais-provedor.caso-de-uso';
import { ListarProvedoresPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-provedores-plataforma.caso-de-uso';
import { ObterProvedorPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/obter-provedor-plataforma.caso-de-uso';
import { SolicitarSaldoProvedorCasoDeUso } from '../aplicacao/casos-de-uso/solicitar-saldo-provedor.caso-de-uso';
import { atorDaRequisicao, paraProvedor } from './mapeadores';
import {
  type AtualizarProvedorEntrada,
  atualizarProvedorEsquema,
  type CredenciaisGravadasResposta,
  type CredenciaisProvedorEntrada,
  credenciaisGravadasEsquema,
  credenciaisProvedorEsquema,
  type IdProvedorEntrada,
  idProvedorEsquema,
  type ListaProvedoresResposta,
  listaProvedoresEsquema,
  type ProvedorResposta,
  provedorRespostaEsquema,
  type SaldoSolicitadoResposta,
  saldoSolicitadoEsquema,
} from './plataforma.esquemas';
import {
  ERROS_ACESSO_PLATAFORMA,
  ERROS_ESCRITA_PLATAFORMA,
  RespostasErro,
} from './respostas-erro.decorator';

/**
 * Provedores de números (spec 010, RF06 a RF09). `{id}` é o identificador do catálogo (ex.:
 * `SMS24H`). Leitura para Super Admin e Suporte; escrita só Super Admin. Credenciais nunca
 * saem (só se estão configuradas).
 */
@ApiTags('plataforma')
@Controller('plataforma/provedores')
@ExigePermissao('plataforma:ler')
@RespostasErro(ERROS_ACESSO_PLATAFORMA)
export class PlataformaProvedoresControlador {
  constructor(
    private readonly listarProvedores: ListarProvedoresPlataformaCasoDeUso,
    private readonly obterProvedor: ObterProvedorPlataformaCasoDeUso,
    private readonly atualizarProvedor: AtualizarProvedorPlataformaCasoDeUso,
    private readonly gravarCredenciais: GravarCredenciaisProvedorCasoDeUso,
    private readonly solicitarSaldo: SolicitarSaldoProvedorCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listarProvedoresPlataforma', summary: 'Provedores do catálogo' })
  @ApiResponse({ status: 200, standardSchema: listaProvedoresEsquema })
  async listar(): Promise<ListaProvedoresResposta> {
    return { itens: (await this.listarProvedores.executar()).map(paraProvedor) };
  }

  @Get(':id')
  @ApiOperation({ operationId: 'obterProvedorPlataforma', summary: 'Um provedor' })
  @ApiResponse({ status: 200, standardSchema: provedorRespostaEsquema })
  @RespostasErro('PLATAFORMA_PROVEDOR_NAO_ENCONTRADO')
  async obter(
    @Param({ schema: idProvedorEsquema }) parametros: IdProvedorEntrada,
  ): Promise<ProvedorResposta> {
    return paraProvedor(await this.obterProvedor.executar({ codigo: parametros.id }));
  }

  @Patch(':id')
  @ExigePermissao('plataforma:configurar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'atualizarProvedorPlataforma',
    summary: 'Liga, desliga ou muda a prioridade (1 a 100)',
  })
  @ApiResponse({ status: 200, standardSchema: provedorRespostaEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_PROVEDOR_NAO_ENCONTRADO',
    'PROVEDORES_CONFIGURACAO_INVALIDA',
    'PROVEDORES_CREDENCIAL_AUSENTE',
    'PROVEDORES_SIMULADO_EM_PRODUCAO',
  )
  async atualizar(
    @Param({ schema: idProvedorEsquema }) parametros: IdProvedorEntrada,
    @Body({ schema: atualizarProvedorEsquema }) corpo: AtualizarProvedorEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ProvedorResposta> {
    const provedor = await this.atualizarProvedor.executar({
      codigo: parametros.id,
      ...(corpo.ativo === undefined ? {} : { ativo: corpo.ativo }),
      ...(corpo.prioridade === undefined ? {} : { prioridade: corpo.prioridade }),
      ator: atorDaRequisicao(usuario),
    });
    return paraProvedor(provedor);
  }

  @Put(':id/credenciais')
  @ExigePermissao('plataforma:configurar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'gravarCredenciaisProvedorPlataforma',
    summary: 'Grava as credenciais (cifradas; nunca devolvidas)',
  })
  @ApiResponse({ status: 200, standardSchema: credenciaisGravadasEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_PROVEDOR_NAO_ENCONTRADO',
    'PROVEDORES_CONFIGURACAO_INVALIDA',
  )
  async credenciais(
    @Param({ schema: idProvedorEsquema }) parametros: IdProvedorEntrada,
    @Body({ schema: credenciaisProvedorEsquema }) corpo: CredenciaisProvedorEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<CredenciaisGravadasResposta> {
    const gravadas = await this.gravarCredenciais.executar({
      codigo: parametros.id,
      credenciais: {
        credencial: corpo.credenciais.credencial,
        ...(corpo.credenciais.segredoWebhook === undefined
          ? {}
          : { segredoWebhook: corpo.credenciais.segredoWebhook }),
      },
      ator: atorDaRequisicao(usuario),
    });
    return {
      credenciaisConfiguradas: true,
      credenciaisAtualizadasEm: gravadas.credenciaisAtualizadasEm.toISOString(),
    };
  }

  @Post(':id/saldo/atualizar')
  @HttpCode(HttpStatus.ACCEPTED)
  @ExigePermissao('plataforma:configurar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'atualizarSaldoProvedorPlataforma',
    summary: 'Pede a leitura do saldo no provedor (assíncrona)',
  })
  @ApiResponse({ status: 202, standardSchema: saldoSolicitadoEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    'PLATAFORMA_PROVEDOR_NAO_ENCONTRADO',
    'PROVEDORES_CREDENCIAL_AUSENTE',
  )
  async saldo(
    @Param({ schema: idProvedorEsquema }) parametros: IdProvedorEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<SaldoSolicitadoResposta> {
    const solicitado = await this.solicitarSaldo.executar({
      codigo: parametros.id,
      ator: atorDaRequisicao(usuario),
    });
    return { solicitadoEm: solicitado.solicitadoEm.toISOString() };
  }
}
