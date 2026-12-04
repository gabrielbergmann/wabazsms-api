import { Injectable } from '@nestjs/common';
import type { PermissaoOrganizacao } from '../../../../compartilhado/dominio/permissoes';
import { BuscarUsuariosPorIdsCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import { ListarUsuariosPorPerfilPlataformaCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/listar-usuarios-por-perfil-plataforma.caso-de-uso';
import { ConsultarMembroCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/consultar-membro.caso-de-uso';
import { ListarUsuariosComPermissaoCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/listar-usuarios-com-permissao.caso-de-uso';
import type { DestinatariosPorta } from '../../aplicacao/portas/destinatarios.porta';

/** Destinatários pelos casos de uso exportados de organizacoes e identidade (fluxo 7). */
@Injectable()
export class DestinatariosAdaptador implements DestinatariosPorta {
  constructor(
    private readonly comPermissaoCasoDeUso: ListarUsuariosComPermissaoCasoDeUso,
    private readonly consultarMembro: ConsultarMembroCasoDeUso,
    private readonly porPerfilPlataforma: ListarUsuariosPorPerfilPlataformaCasoDeUso,
    private readonly buscarUsuarios: BuscarUsuariosPorIdsCasoDeUso,
  ) {}

  comPermissao(organizacaoId: string, permissao: PermissaoOrganizacao): Promise<string[]> {
    return this.comPermissaoCasoDeUso.executar({ organizacaoId, permissao });
  }

  comPerfilPlataforma(perfil: 'SUPER_ADMIN' | 'SUPORTE'): Promise<string[]> {
    return this.porPerfilPlataforma.executar({ perfil });
  }

  async membrosAtivos(organizacaoId: string, usuarioIds: readonly string[]): Promise<string[]> {
    const membros = await Promise.all(
      usuarioIds.map(async (usuarioId) => ({
        usuarioId,
        membro: await this.consultarMembro.executar({ organizacaoId, usuarioId }),
      })),
    );
    return membros
      .filter(({ membro }) => membro?.status === 'ATIVO')
      .map(({ usuarioId }) => usuarioId);
  }

  async usuariosAtivos(usuarioIds: readonly string[]): Promise<string[]> {
    const usuarios = await this.buscarUsuarios.executar({ ids: usuarioIds });
    return usuarios.filter((usuario) => usuario.status === 'ATIVO').map((usuario) => usuario.id);
  }
}
