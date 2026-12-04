import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { EditarOrganizacaoCasoDeUso } from '../aplicacao/casos-de-uso/editar-organizacao.caso-de-uso';
import { ObterOrganizacaoCasoDeUso } from '../aplicacao/casos-de-uso/obter-organizacao.caso-de-uso';
import type { EdicaoOrganizacao } from '../dominio/organizacao.entidade';
import { atorDe, paraOrganizacaoResposta } from './mapeadores';
import {
  type EditarOrganizacaoEntrada,
  editarOrganizacaoEsquema,
  type OrganizacaoResposta,
  organizacaoEsquema,
} from './organizacoes.esquemas';

/** Dados da organização ativa (RF08 da spec 003). */
@ApiTags('organizacao')
@Controller('organizacao')
export class OrganizacaoControlador {
  constructor(
    private readonly obterOrganizacao: ObterOrganizacaoCasoDeUso,
    private readonly editarOrganizacao: EditarOrganizacaoCasoDeUso,
  ) {}

  @Get()
  @ExigePermissao('organizacao:ler')
  @ApiOperation({ operationId: 'obterOrganizacao', summary: 'Dados da organização ativa' })
  @ApiResponse({ status: 200, standardSchema: organizacaoEsquema })
  async obter(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<OrganizacaoResposta> {
    const ator = atorDe(usuario);
    return paraOrganizacaoResposta(
      await this.obterOrganizacao.executar({ organizacaoId: ator.organizacaoId }),
    );
  }

  @Patch()
  @ExigePermissao('organizacao:editar')
  @ApiOperation({ operationId: 'editarOrganizacao', summary: 'Edita os dados da organização' })
  @ApiResponse({ status: 200, standardSchema: organizacaoEsquema })
  async editar(
    @Body({ schema: editarOrganizacaoEsquema }) corpo: EditarOrganizacaoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<OrganizacaoResposta> {
    const edicao: EdicaoOrganizacao = {
      ...(corpo.nome === undefined ? {} : { nome: corpo.nome }),
      ...(corpo.documento === undefined ? {} : { documento: corpo.documento }),
      ...(corpo.emailContato === undefined ? {} : { emailContato: corpo.emailContato }),
      ...(corpo.telefone === undefined ? {} : { telefone: corpo.telefone }),
    };
    return paraOrganizacaoResposta(
      await this.editarOrganizacao.executar({ ator: atorDe(usuario), edicao }),
    );
  }
}
