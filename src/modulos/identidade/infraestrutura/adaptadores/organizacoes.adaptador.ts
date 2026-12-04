import { Injectable } from '@nestjs/common';
import { CriarOrganizacaoInicialCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/criar-organizacao-inicial.caso-de-uso';
import { ListarOrganizacoesDoUsuarioCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/listar-organizacoes-do-usuario.caso-de-uso';
import { ObterAcessoDoUsuarioCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-acesso-do-usuario.caso-de-uso';
import { RegistrarAcessoOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/registrar-acesso-organizacao.caso-de-uso';
import type {
  DadosOrganizacaoInicial,
  OrganizacaoInicialPorta,
} from '../../aplicacao/portas/organizacao-inicial.porta';
import type {
  AcessoNaSessao,
  EntradaAcesso,
  OrganizacaoDoUsuario,
  OrganizacoesDoUsuarioPorta,
} from '../../aplicacao/portas/organizacoes-do-usuario.porta';

/** Ponte para o módulo organizacoes, pelos casos de uso que ele exporta (ADR-002). */
@Injectable()
export class OrganizacoesAdaptador implements OrganizacaoInicialPorta, OrganizacoesDoUsuarioPorta {
  constructor(
    private readonly criarInicial: CriarOrganizacaoInicialCasoDeUso,
    private readonly listarDoUsuario: ListarOrganizacoesDoUsuarioCasoDeUso,
    private readonly obterAcesso: ObterAcessoDoUsuarioCasoDeUso,
    private readonly registrarAcessoOrganizacao: RegistrarAcessoOrganizacaoCasoDeUso,
  ) {}

  criar(dados: DadosOrganizacaoInicial): Promise<{ organizacaoId: string }> {
    return this.criarInicial.executar(dados);
  }

  async listar(usuarioId: string): Promise<OrganizacaoDoUsuario[]> {
    const vinculos = await this.listarDoUsuario.executar({ usuarioId });
    return vinculos.map((vinculo) => ({
      id: vinculo.organizacaoId,
      nome: vinculo.nome,
      perfil: vinculo.perfil,
      status: vinculo.status,
    }));
  }

  acesso(entrada: EntradaAcesso): Promise<AcessoNaSessao> {
    return this.obterAcesso.executar(entrada);
  }

  registrarAcesso(usuarioId: string, organizacaoId: string): Promise<void> {
    return this.registrarAcessoOrganizacao.executar({ usuarioId, organizacaoId });
  }
}
