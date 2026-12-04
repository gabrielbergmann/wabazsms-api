import { Inject, Injectable } from '@nestjs/common';
import {
  ehPermissaoOrganizacao,
  ehPermissaoPlataforma,
  type PermissaoOrganizacao,
  type PermissaoPlataforma,
} from '../../../../compartilhado/dominio/permissoes';
import { calcularAcesso, type PerfilPlataforma } from '../../dominio/catalogo-permissoes';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';

export interface EntradaAcessoDoUsuario {
  usuarioId: string;
  organizacaoId: string | null;
  perfilPlataforma: PerfilPlataforma | null;
  doisFatoresAtivo: boolean;
  segundoFatorVerificado: boolean;
}

export interface AcessoDoUsuario {
  /** Utilizáveis agora na organização ativa (vazio sem organização, membro inativo ou bloqueio). */
  permissoes: PermissaoOrganizacao[];
  exigeSegundoFator: boolean;
  permissoesPlataforma: PermissaoPlataforma[];
}

/** Permissões para a `SessaoAtual` (RF06 da spec 003). Exportado para a identidade. */
@Injectable()
export class ObterAcessoDoUsuarioCasoDeUso {
  constructor(@Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio) {}

  async executar(entrada: EntradaAcessoDoUsuario): Promise<AcessoDoUsuario> {
    const fator = {
      doisFatoresAtivo: entrada.doisFatoresAtivo,
      segundoFatorVerificado: entrada.segundoFatorVerificado,
    };
    const acesso =
      entrada.organizacaoId === null
        ? null
        : await this.membros.buscarAcesso(entrada.organizacaoId, entrada.usuarioId);
    const utilizavel =
      acesso?.statusMembro === 'ATIVO' && acesso.statusOrganizacao === 'ATIVA'
        ? acesso.perfil
        : null;
    const organizacao = calcularAcesso(utilizavel, fator);
    const plataforma = calcularAcesso(entrada.perfilPlataforma, fator);
    return {
      permissoes: organizacao.permissoes.filter(ehPermissaoOrganizacao),
      exigeSegundoFator: organizacao.exigeSegundoFator,
      permissoesPlataforma: plataforma.permissoes.filter(ehPermissaoPlataforma),
    };
  }
}
