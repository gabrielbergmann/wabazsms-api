import { Inject, Injectable } from '@nestjs/common';
import type { PermissaoOrganizacao } from '../../../../compartilhado/dominio/permissoes';
import { CATALOGO_PERMISSOES } from '../../dominio/catalogo-permissoes';
import type { PerfilMembro } from '../../dominio/membro.entidade';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';

const PERFIS_MEMBRO: readonly PerfilMembro[] = ['ADMIN', 'OPERADOR', 'FINANCEIRO'];

/**
 * Usuários dos membros `ATIVO` cujo perfil tem a permissão (exportado para as notificações).
 * A exigência de 2FA não entra: é sobre usar a permissão, não sobre ser avisado.
 */
@Injectable()
export class ListarUsuariosComPermissaoCasoDeUso {
  constructor(@Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio) {}

  async executar(entrada: {
    organizacaoId: string;
    permissao: PermissaoOrganizacao;
  }): Promise<string[]> {
    const perfis = PERFIS_MEMBRO.filter((perfil) =>
      CATALOGO_PERMISSOES[entrada.permissao].perfis.includes(perfil),
    );
    const membros = await this.membros.listarAtivosComPerfis(entrada.organizacaoId, perfis);
    return membros.map((membro) => membro.usuarioId);
  }
}
