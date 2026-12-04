import { Readable, type Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { AceitarTermosCasoDeUso } from '../aplicacao/casos-de-uso/aceitar-termos.caso-de-uso';
import { ExportarExtratoCsvCasoDeUso } from '../aplicacao/casos-de-uso/exportar-extrato-csv.caso-de-uso';
import { ListarLancamentosCasoDeUso } from '../aplicacao/casos-de-uso/listar-lancamentos.caso-de-uso';
import { ObterCarteiraCasoDeUso } from '../aplicacao/casos-de-uso/obter-carteira.caso-de-uso';
import {
  type AceitarTermosEntrada,
  aceitarTermosEsquema,
  type CarteiraResumoResposta,
  carteiraResumoEsquema,
  type FiltroExtratoEntrada,
  filtroExtratoEsquema,
  type ListarLancamentosEntrada,
  listarLancamentosEsquema,
  type PaginaLancamentosResposta,
  paginaLancamentosEsquema,
} from './carteira.esquemas';
import {
  filtroExtrato,
  organizacaoAtiva,
  paraCarteiraResumo,
  paraLancamentoResposta,
} from './mapeadores';

/** O que o CSV usa da resposta do Express (recorte que facilita o teste). */
export interface RespostaCsv extends Writable {
  status(codigo: number): unknown;
  setHeader(nome: string, valor: string): unknown;
}

/** Carteira da organização ativa (RF13 a RF17 da spec 004). */
@ApiTags('carteira')
@Controller('carteira')
export class CarteiraControlador {
  constructor(
    private readonly obterCarteira: ObterCarteiraCasoDeUso,
    private readonly aceitarTermos: AceitarTermosCasoDeUso,
    private readonly listarLancamentos: ListarLancamentosCasoDeUso,
    private readonly exportarExtrato: ExportarExtratoCsvCasoDeUso,
  ) {}

  @Get()
  @ExigePermissao('carteira:ler-saldo')
  @ApiOperation({
    operationId: 'obterCarteira',
    summary: 'Saldos, situação dos Termos e limites da recarga',
  })
  @ApiResponse({ status: 200, standardSchema: carteiraResumoEsquema })
  async obter(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<CarteiraResumoResposta> {
    return paraCarteiraResumo(
      await this.obterCarteira.executar({
        organizacaoId: organizacaoAtiva(usuario),
        usuarioId: usuario.usuarioId,
      }),
    );
  }

  @Post('termos/aceitar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ExigePermissao('carteira:recarregar')
  @ApiOperation({
    operationId: 'aceitarTermos',
    summary: 'Aceita a versão atual dos Termos de Uso da carteira',
  })
  async aceitar(
    @Body({ schema: aceitarTermosEsquema }) corpo: AceitarTermosEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.aceitarTermos.executar({
      usuarioId: usuario.usuarioId,
      organizacaoId: organizacaoAtiva(usuario),
      versao: corpo.versao,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
  }

  @Get('lancamentos')
  @ExigePermissao('carteira:ler-extrato')
  @ApiOperation({
    operationId: 'listarLancamentos',
    summary: 'Extrato da carteira, do mais novo para o mais antigo',
  })
  @ApiResponse({ status: 200, standardSchema: paginaLancamentosEsquema })
  async listar(
    @Query({ schema: listarLancamentosEsquema }) consulta: ListarLancamentosEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaLancamentosResposta> {
    const pagina = await this.listarLancamentos.executar({
      ...filtroExtrato(organizacaoAtiva(usuario), consulta),
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
    });
    return { ...pagina, itens: pagina.itens.map(paraLancamentoResposta) };
  }

  /** CSV em fluxo (RNF06): o limite de linhas é conferido antes do primeiro byte. */
  @Get('lancamentos.csv')
  @ExigePermissao('carteira:ler-extrato')
  @ApiOperation({ operationId: 'exportarExtratoCsv', summary: 'Extrato em CSV' })
  @ApiProduces('text/csv')
  @ApiResponse({ status: 200, description: 'Arquivo CSV (UTF-8 com BOM, separador `;`).' })
  async exportar(
    @Query({ schema: filtroExtratoEsquema }) consulta: FiltroExtratoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Res() res: RespostaCsv,
  ): Promise<void> {
    const extrato = await this.exportarExtrato.executar(
      filtroExtrato(organizacaoAtiva(usuario), consulta),
    );
    res.status(HttpStatus.OK);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${extrato.nomeArquivo}"`);
    res.setHeader('Cache-Control', 'no-store');
    await pipeline(Readable.from(extrato.linhas), res);
  }
}
