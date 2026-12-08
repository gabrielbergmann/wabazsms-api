import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { ObterPainelIndicadoresCasoDeUso } from '../aplicacao/casos-de-uso/obter-painel-indicadores.caso-de-uso';
import { paraPainel } from './mapeadores';
import {
  type PainelConsulta,
  type PainelResposta,
  painelConsultaEsquema,
  painelRespostaEsquema,
} from './plataforma.esquemas';
import { ERROS_ACESSO_PLATAFORMA, RespostasErro } from './respostas-erro.decorator';

/** Painel de indicadores da plataforma (spec 010, RF29 e RF30). Super Admin e Suporte. */
@ApiTags('plataforma')
@Controller('plataforma/painel')
@ExigePermissao('plataforma:ler')
export class PlataformaPainelControlador {
  constructor(private readonly obterPainel: ObterPainelIndicadoresCasoDeUso) {}

  @Get()
  @ApiOperation({
    operationId: 'obterPainelPlataforma',
    summary: 'Indicadores do período (padrão 30 dias, máximo 366)',
  })
  @ApiResponse({ status: 200, standardSchema: painelRespostaEsquema })
  @RespostasErro(
    ERROS_ACESSO_PLATAFORMA,
    'VALIDACAO_ENTRADA_INVALIDA',
    'PLATAFORMA_PERIODO_INVALIDO',
  )
  async obter(
    @Query({ schema: painelConsultaEsquema }) consulta: PainelConsulta,
  ): Promise<PainelResposta> {
    const painel = await this.obterPainel.executar({
      ...(consulta.de === undefined ? {} : { de: new Date(consulta.de) }),
      ...(consulta.ate === undefined ? {} : { ate: new Date(consulta.ate) }),
    });
    return paraPainel(painel);
  }
}
