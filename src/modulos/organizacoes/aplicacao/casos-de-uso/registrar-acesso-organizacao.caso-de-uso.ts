import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';

/**
 * Parte da organização na troca de organização ativa (RF07 da spec 003): confere que o usuário
 * é membro `ATIVO` e grava `ultimo_acesso_em`. A sessão é gravada pela identidade.
 */
@Injectable()
export class RegistrarAcessoOrganizacaoCasoDeUso {
  constructor(
    @Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: { usuarioId: string; organizacaoId: string }): Promise<void> {
    const membro = await this.membros.buscarDoUsuario(entrada.organizacaoId, entrada.usuarioId);
    if (!membro?.ehAtivo()) throw OrganizacoesErros.organizacaoNaoEncontrada();
    membro.registrarAcesso(this.relogio.agora());
    await this.membros.salvar(membro);
  }
}
