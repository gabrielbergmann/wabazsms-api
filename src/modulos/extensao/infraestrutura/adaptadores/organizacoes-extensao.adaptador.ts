import { Injectable } from '@nestjs/common';
import { ObterAcessoDoUsuarioCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-acesso-do-usuario.caso-de-uso';
import { ObterOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-organizacao.caso-de-uso';
import type { OrganizacoesExtensaoPorta } from '../../aplicacao/portas/organizacoes-extensao.porta';

@Injectable()
export class OrganizacoesExtensaoAdaptador implements OrganizacoesExtensaoPorta {
  constructor(
    private readonly obterAcesso: ObterAcessoDoUsuarioCasoDeUso,
    private readonly obterOrganizacao: ObterOrganizacaoCasoDeUso,
  ) {}

  async podeLerPedidos(entrada: {
    usuarioId: string;
    organizacaoId: string;
    doisFatoresAtivo: boolean;
    segundoFatorVerificado: boolean;
  }): Promise<boolean> {
    const { permissoes } = await this.obterAcesso.executar({
      usuarioId: entrada.usuarioId,
      organizacaoId: entrada.organizacaoId,
      perfilPlataforma: null,
      doisFatoresAtivo: entrada.doisFatoresAtivo,
      segundoFatorVerificado: entrada.segundoFatorVerificado,
    });
    return permissoes.includes('pedidos:ler');
  }

  async nome(organizacaoId: string): Promise<string> {
    return (await this.obterOrganizacao.executar({ organizacaoId })).nome;
  }
}
