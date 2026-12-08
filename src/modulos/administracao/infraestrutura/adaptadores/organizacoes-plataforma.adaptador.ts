import { Injectable } from '@nestjs/common';
import { BloquearOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/bloquear-organizacao.caso-de-uso';
import { DesbloquearOrganizacaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/desbloquear-organizacao.caso-de-uso';
import { ListarNomesOrganizacoesCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/listar-nomes-organizacoes.caso-de-uso';
import { ListarOrganizacoesDoUsuarioCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/listar-organizacoes-do-usuario.caso-de-uso';
import {
  ListarOrganizacoesPlataformaCasoDeUso,
  type PaginaOrganizacoesPlataforma,
} from '../../../organizacoes/aplicacao/casos-de-uso/listar-organizacoes-plataforma.caso-de-uso';
import type { MudarBloqueioOrganizacao } from '../../../organizacoes/aplicacao/casos-de-uso/mudar-bloqueio-organizacao';
import { ObterOrganizacaoPlataformaCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/obter-organizacao-plataforma.caso-de-uso';
import type { Pagina } from '../../aplicacao/contratos-plataforma';
import type {
  EntradaBloqueioOrganizacao,
  FiltroOrganizacoesPlataforma,
  OrganizacaoComMembros,
  OrganizacaoPlataforma,
  OrganizacoesPlataformaPorta,
  VinculoUsuarioPlataforma,
} from '../../aplicacao/portas/organizacoes-plataforma.porta';
import { aoRecusar } from './erros-donos';

type PropsOrganizacao = PaginaOrganizacoesPlataforma['itens'][number];

const ORGANIZACAO_NAO_ENCONTRADA = ['ORGANIZACAO_NAO_ENCONTRADA'];

export function organizacaoPlataforma(props: PropsOrganizacao): OrganizacaoPlataforma {
  return {
    id: props.id,
    nome: props.nome,
    documentoTipo: props.documentoTipo,
    documentoNumero: props.documentoNumero,
    emailContato: props.emailContato,
    telefone: props.telefone,
    status: props.status,
    bloqueadaEm: props.bloqueadaEm,
    bloqueioMotivo: props.bloqueioMotivo,
    criadoEm: props.criadoEm,
    atualizadoEm: props.atualizadoEm,
  };
}

/** Organizações, membros e bloqueio pelos casos de uso exportados da 002/003. */
@Injectable()
export class OrganizacoesPlataformaAdaptador implements OrganizacoesPlataformaPorta {
  constructor(
    private readonly listarOrganizacoes: ListarOrganizacoesPlataformaCasoDeUso,
    private readonly obterOrganizacao: ObterOrganizacaoPlataformaCasoDeUso,
    private readonly listarNomes: ListarNomesOrganizacoesCasoDeUso,
    private readonly bloquearOrganizacao: BloquearOrganizacaoCasoDeUso,
    private readonly desbloquearOrganizacao: DesbloquearOrganizacaoCasoDeUso,
    private readonly listarDoUsuario: ListarOrganizacoesDoUsuarioCasoDeUso,
  ) {}

  async listar(filtro: FiltroOrganizacoesPlataforma): Promise<Pagina<OrganizacaoPlataforma>> {
    const pagina = await this.listarOrganizacoes.executar(filtro);
    return { ...pagina, itens: pagina.itens.map(organizacaoPlataforma) };
  }

  async obter(organizacaoId: string): Promise<OrganizacaoComMembros | null> {
    const detalhe = await aoRecusar(
      this.obterOrganizacao.executar({ organizacaoId }),
      ORGANIZACAO_NAO_ENCONTRADA,
      null,
    );
    if (detalhe === null) return null;
    return {
      organizacao: organizacaoPlataforma(detalhe.organizacao),
      membros: detalhe.membros.map((membro) => ({
        usuarioId: membro.usuarioId,
        nome: membro.nome,
        email: membro.email,
        perfil: membro.perfil,
        status: membro.status,
        ultimoAcessoEm: membro.ultimoAcessoEm,
        criadoEm: membro.criadoEm,
      })),
      totalMembros: detalhe.totalMembros,
    };
  }

  async existe(organizacaoId: string): Promise<boolean> {
    return (await this.listarNomes.executar([organizacaoId])).has(organizacaoId);
  }

  nomes(organizacaoIds: readonly string[]): Promise<Map<string, string>> {
    return this.listarNomes.executar(organizacaoIds);
  }

  bloquear(entrada: EntradaBloqueioOrganizacao): Promise<boolean> {
    return this.mudar(this.bloquearOrganizacao, entrada);
  }

  desbloquear(entrada: EntradaBloqueioOrganizacao): Promise<boolean> {
    return this.mudar(this.desbloquearOrganizacao, entrada);
  }

  async organizacoesDoUsuario(usuarioId: string): Promise<VinculoUsuarioPlataforma[]> {
    const vinculos = await this.listarDoUsuario.executar({ usuarioId });
    return vinculos.map((vinculo) => ({ ...vinculo }));
  }

  private async mudar(
    casoDeUso: MudarBloqueioOrganizacao,
    entrada: EntradaBloqueioOrganizacao,
  ): Promise<boolean> {
    const mudanca = casoDeUso.executar({
      organizacaoId: entrada.organizacaoId,
      motivo: entrada.motivo,
      autorUsuarioId: entrada.ator.usuarioId,
      ...(entrada.ator.ip === undefined ? {} : { ip: entrada.ator.ip }),
      ...(entrada.ator.rastreio === undefined ? {} : { rastreio: entrada.ator.rastreio }),
    });
    return (await aoRecusar(mudanca, ORGANIZACAO_NAO_ENCONTRADA, null)) !== null;
  }
}
