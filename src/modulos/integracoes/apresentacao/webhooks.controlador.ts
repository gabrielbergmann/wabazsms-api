import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { AtualizarWebhookCasoDeUso } from '../aplicacao/casos-de-uso/atualizar-webhook.caso-de-uso';
import { CriarWebhookCasoDeUso } from '../aplicacao/casos-de-uso/criar-webhook.caso-de-uso';
import { ListarEntregasWebhookCasoDeUso } from '../aplicacao/casos-de-uso/listar-entregas-webhook.caso-de-uso';
import { ListarWebhooksCasoDeUso } from '../aplicacao/casos-de-uso/listar-webhooks.caso-de-uso';
import { ObterEntregaWebhookCasoDeUso } from '../aplicacao/casos-de-uso/obter-entrega-webhook.caso-de-uso';
import { ObterWebhookCasoDeUso } from '../aplicacao/casos-de-uso/obter-webhook.caso-de-uso';
import { ReenviarEntregaWebhookCasoDeUso } from '../aplicacao/casos-de-uso/reenviar-entrega-webhook.caso-de-uso';
import { RemoverWebhookCasoDeUso } from '../aplicacao/casos-de-uso/remover-webhook.caso-de-uso';
import { RotacionarSegredoWebhookCasoDeUso } from '../aplicacao/casos-de-uso/rotacionar-segredo-webhook.caso-de-uso';
import { TestarWebhookCasoDeUso } from '../aplicacao/casos-de-uso/testar-webhook.caso-de-uso';
import {
  type AtualizarWebhookEntrada,
  atualizarWebhookEsquema,
  type CriarWebhookEntrada,
  criarWebhookEsquema,
  type EntregaAceitaResposta,
  type EntregaWebhookDetalheResposta,
  entregaAceitaEsquema,
  entregaWebhookDetalheEsquema,
  type IdEntrada,
  type IdEntregaEntrada,
  idEntregaEsquema,
  idEsquema,
  type ListarEntregasEntrada,
  type ListaWebhooksResposta,
  listarEntregasEsquema,
  listaWebhooksEsquema,
  type PaginaEntregasWebhookResposta,
  paginaEntregasWebhookEsquema,
  type SegredoWebhookResposta,
  segredoWebhookEsquema,
  type WebhookCriadoResposta,
  type WebhookResposta,
  webhookCriadoEsquema,
  webhookRespostaEsquema,
} from './integracoes.esquemas';
import {
  organizacaoAtiva,
  paraEntregaDetalhe,
  paraEntregaResumo,
  paraWebhook,
  paraWebhookCriado,
  rastreioDaSessao,
} from './mapeadores';
import { RespostasErro } from './respostas-erro.decorator';

/** Webhooks de saída da organização ativa (spec 009, RF17 a RF26): só o Admin. */
@ApiTags('integracoes')
@Controller('integracoes/webhooks')
@ExigePermissao('integracoes:gerenciar')
export class WebhooksControlador {
  constructor(
    private readonly criarWebhook: CriarWebhookCasoDeUso,
    private readonly listarWebhooks: ListarWebhooksCasoDeUso,
    private readonly obterWebhook: ObterWebhookCasoDeUso,
    private readonly atualizarWebhook: AtualizarWebhookCasoDeUso,
    private readonly rotacionarSegredo: RotacionarSegredoWebhookCasoDeUso,
    private readonly removerWebhook: RemoverWebhookCasoDeUso,
    private readonly testarWebhook: TestarWebhookCasoDeUso,
    private readonly listarEntregas: ListarEntregasWebhookCasoDeUso,
    private readonly obterEntrega: ObterEntregaWebhookCasoDeUso,
    private readonly reenviarEntrega: ReenviarEntregaWebhookCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listarWebhooks', summary: 'Webhooks da organização' })
  @ApiResponse({ status: 200, standardSchema: listaWebhooksEsquema })
  async listar(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<ListaWebhooksResposta> {
    const webhooks = await this.listarWebhooks.executar({
      organizacaoId: organizacaoAtiva(usuario),
    });
    return { itens: webhooks.map(paraWebhook) };
  }

  @Post()
  @ApiOperation({
    operationId: 'criarWebhook',
    summary: 'Cadastra um webhook (o segredo aparece só nesta resposta)',
  })
  @ApiResponse({ status: 201, standardSchema: webhookCriadoEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA', 'WEBHOOK_URL_NAO_PERMITIDA', 'WEBHOOK_LIMITE')
  async criar(
    @Body({ schema: criarWebhookEsquema }) corpo: CriarWebhookEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<WebhookCriadoResposta> {
    const criado = await this.criarWebhook.executar({
      organizacaoId: organizacaoAtiva(usuario),
      usuarioId: usuario.usuarioId,
      url: corpo.url,
      descricao: corpo.descricao ?? null,
      eventos: corpo.eventos,
      ...rastreioDaSessao(usuario),
    });
    return paraWebhookCriado(criado);
  }

  @Get(':id')
  @ApiOperation({ operationId: 'obterWebhook', summary: 'Um webhook' })
  @ApiResponse({ status: 200, standardSchema: webhookRespostaEsquema })
  @RespostasErro('WEBHOOK_NAO_ENCONTRADO')
  async obter(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<WebhookResposta> {
    const visao = await this.obterWebhook.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
    });
    return paraWebhook(visao);
  }

  @Patch(':id')
  @ApiOperation({
    operationId: 'atualizarWebhook',
    summary: 'Altera URL, descrição, eventos ou situação (reativar zera as falhas seguidas)',
  })
  @ApiResponse({ status: 200, standardSchema: webhookRespostaEsquema })
  @RespostasErro(
    'VALIDACAO_ENTRADA_INVALIDA',
    'WEBHOOK_URL_NAO_PERMITIDA',
    'WEBHOOK_NAO_ENCONTRADO',
  )
  async atualizar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Body({ schema: atualizarWebhookEsquema }) corpo: AtualizarWebhookEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<WebhookResposta> {
    const visao = await this.atualizarWebhook.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
      usuarioId: usuario.usuarioId,
      ...(corpo.url === undefined ? {} : { url: corpo.url }),
      ...(corpo.descricao === undefined ? {} : { descricao: corpo.descricao }),
      ...(corpo.eventos === undefined ? {} : { eventos: corpo.eventos }),
      ...(corpo.ativo === undefined ? {} : { ativo: corpo.ativo }),
      ...rastreioDaSessao(usuario),
    });
    return paraWebhook(visao);
  }

  @Post(':id/segredo/rotacionar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'rotacionarSegredoWebhook',
    summary: 'Gera um segredo novo (mostrado só nesta resposta); o antigo deixa de valer',
  })
  @ApiResponse({ status: 200, standardSchema: segredoWebhookEsquema })
  @RespostasErro('WEBHOOK_NAO_ENCONTRADO')
  async rotacionar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<SegredoWebhookResposta> {
    return this.rotacionarSegredo.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
      usuarioId: usuario.usuarioId,
      ...rastreioDaSessao(usuario),
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'removerWebhook', summary: 'Remove o webhook e as entregas dele' })
  @ApiResponse({ status: 204, description: 'Removido.' })
  @RespostasErro('WEBHOOK_NAO_ENCONTRADO')
  async remover(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.removerWebhook.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
      usuarioId: usuario.usuarioId,
      ...rastreioDaSessao(usuario),
    });
  }

  @Post(':id/testar')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ operationId: 'testarWebhook', summary: 'Envia o evento webhook.teste' })
  @ApiResponse({ status: 202, standardSchema: entregaAceitaEsquema })
  @RespostasErro('WEBHOOK_NAO_ENCONTRADO', 'WEBHOOK_INATIVO')
  async testar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<EntregaAceitaResposta> {
    return this.testarWebhook.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
    });
  }

  @Get(':id/entregas')
  @ApiOperation({
    operationId: 'listarEntregasWebhook',
    summary: 'Entregas do webhook, mais recentes primeiro',
  })
  @ApiResponse({ status: 200, standardSchema: paginaEntregasWebhookEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA', 'WEBHOOK_NAO_ENCONTRADO')
  async entregas(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @Query({ schema: listarEntregasEsquema }) consulta: ListarEntregasEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaEntregasWebhookResposta> {
    const pagina = await this.listarEntregas.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
      ...(consulta.tipoEvento === undefined ? {} : { tipoEvento: consulta.tipoEvento }),
    });
    return { ...pagina, itens: pagina.itens.map(paraEntregaResumo) };
  }

  @Get(':id/entregas/:entregaId')
  @ApiOperation({
    operationId: 'obterEntregaWebhook',
    summary: 'Uma entrega com o corpo enviado e as tentativas',
  })
  @ApiResponse({ status: 200, standardSchema: entregaWebhookDetalheEsquema })
  @RespostasErro('WEBHOOK_NAO_ENCONTRADO', 'WEBHOOK_ENTREGA_NAO_ENCONTRADA')
  async entrega(
    @Param({ schema: idEntregaEsquema }) parametros: IdEntregaEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<EntregaWebhookDetalheResposta> {
    const detalhe = await this.obterEntrega.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
      entregaId: parametros.entregaId,
    });
    return paraEntregaDetalhe(detalhe);
  }

  @Post(':id/entregas/:entregaId/reenviar')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    operationId: 'reenviarEntregaWebhook',
    summary: 'Reenvia a entrega com o mesmo evento e corpo (novo ciclo de tentativas)',
  })
  @ApiResponse({ status: 202, standardSchema: entregaAceitaEsquema })
  @RespostasErro(
    'WEBHOOK_NAO_ENCONTRADO',
    'WEBHOOK_ENTREGA_NAO_ENCONTRADA',
    'WEBHOOK_ENTREGA_EM_ANDAMENTO',
    'WEBHOOK_INATIVO',
  )
  async reenviar(
    @Param({ schema: idEntregaEsquema }) parametros: IdEntregaEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<EntregaAceitaResposta> {
    return this.reenviarEntrega.executar({
      organizacaoId: organizacaoAtiva(usuario),
      webhookId: parametros.id,
      entregaId: parametros.entregaId,
    });
  }
}
