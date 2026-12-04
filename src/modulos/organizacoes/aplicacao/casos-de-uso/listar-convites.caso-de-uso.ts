import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { SituacaoConvite } from '../../dominio/convite.entidade';
import { CONVITE_REPOSITORIO, type ConviteRepositorio } from '../portas/convite.repositorio';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { type ConviteVisao, montarVisoesConvite } from './convite-visao';

/** Convites da organização ativa, mais novos primeiro, com filtro de situação (RF20). */
@Injectable()
export class ListarConvitesCasoDeUso {
  constructor(
    @Inject(CONVITE_REPOSITORIO) private readonly convites: ConviteRepositorio,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    pagina: number;
    tamanho: number;
    situacao?: SituacaoConvite;
  }): Promise<{ itens: ConviteVisao[]; total: number; pagina: number; tamanho: number }> {
    const agora = this.relogio.agora();
    const { itens, total } = await this.convites.listar({
      organizacaoId: entrada.organizacaoId,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
      agora,
      ...(entrada.situacao === undefined ? {} : { situacao: entrada.situacao }),
    });
    return {
      itens: await montarVisoesConvite(itens, this.usuarios, agora),
      total,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
    };
  }
}
