import { Inject, Injectable } from '@nestjs/common';
import { escopoDaPermissao, type Permissao } from '../../../../compartilhado/dominio/permissoes';
import {
  avaliarPermissao,
  type PerfilPlataforma,
  type RecusaPermissao,
} from '../../dominio/catalogo-permissoes';
import type { PerfilMembro } from '../../dominio/membro.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';

export interface EntradaAvaliarPermissao {
  /** Todas precisam ser atendidas; todas têm o mesmo escopo (garantido pelo decorator). */
  permissoes: readonly [Permissao, ...Permissao[]];
  usuarioId: string;
  organizacaoId: string | null;
  perfilPlataforma: PerfilPlataforma | null;
  doisFatoresAtivo: boolean;
  segundoFatorVerificado: boolean;
}

export interface ResultadoPermissao {
  /** Perfil na organização ativa (só para permissões da organização). */
  perfilOrganizacao: PerfilMembro | null;
}

const erroDaRecusa = (recusa: RecusaPermissao, permissao: Permissao) =>
  recusa === 'ACESSO_NEGADO'
    ? OrganizacoesErros.acessoNegado({ permissao })
    : OrganizacoesErros.segundoFatorObrigatorio();

/**
 * Recusa das rotas da plataforma (spec 010, RF02 e RF03): sem perfil, `PLATAFORMA_ACESSO_NEGADO`;
 * com perfil sem a permissão (Suporte numa rota de escrita), `PLATAFORMA_SOMENTE_LEITURA`. A
 * falta de 2FA mantém o código da 003.
 */
const erroDaRecusaPlataforma = (
  recusa: RecusaPermissao,
  permissao: Permissao,
  perfil: PerfilPlataforma | null,
) => {
  if (recusa === 'ACESSO_SEGUNDO_FATOR_OBRIGATORIO') {
    return OrganizacoesErros.segundoFatorObrigatorio();
  }
  return perfil === null
    ? OrganizacoesErros.plataformaAcessoNegado({ permissao })
    : OrganizacoesErros.plataformaSomenteLeitura({ permissao });
};

/**
 * Decide o acesso de uma rota com `@ExigePermissao()` (fluxo 1 da spec 003, RF02 a RF05). Para
 * permissões da organização, faz uma única consulta: membro com a organização (RNF01).
 */
@Injectable()
export class AvaliarPermissaoCasoDeUso {
  constructor(@Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio) {}

  async executar(entrada: EntradaAvaliarPermissao): Promise<ResultadoPermissao> {
    const fator = {
      doisFatoresAtivo: entrada.doisFatoresAtivo,
      segundoFatorVerificado: entrada.segundoFatorVerificado,
    };
    const [primeira] = entrada.permissoes;

    if (escopoDaPermissao(primeira) === 'PLATAFORMA') {
      for (const permissao of entrada.permissoes) {
        const recusa = avaliarPermissao(permissao, entrada.perfilPlataforma, fator);
        if (recusa !== null) {
          throw erroDaRecusaPlataforma(recusa, permissao, entrada.perfilPlataforma);
        }
      }
      return { perfilOrganizacao: null };
    }

    if (entrada.organizacaoId === null) throw OrganizacoesErros.semOrganizacaoAtiva();
    const acesso = await this.membros.buscarAcesso(entrada.organizacaoId, entrada.usuarioId);
    if (acesso?.statusMembro !== 'ATIVO') {
      throw OrganizacoesErros.acessoNegado({ motivo: 'MEMBRO_INATIVO_OU_AUSENTE' });
    }
    if (acesso.statusOrganizacao === 'BLOQUEADA') throw OrganizacoesErros.organizacaoBloqueada();
    for (const permissao of entrada.permissoes) {
      const recusa = avaliarPermissao(permissao, acesso.perfil, fator);
      if (recusa !== null) throw erroDaRecusa(recusa, permissao);
    }
    return { perfilOrganizacao: acesso.perfil };
  }
}
