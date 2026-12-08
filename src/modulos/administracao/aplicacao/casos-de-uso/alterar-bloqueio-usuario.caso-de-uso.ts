import { Inject, Injectable } from '@nestjs/common';
import { motivoValidado } from '../../dominio/motivo';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import type { AtorPlataforma } from '../ator-plataforma';
import {
  USUARIOS_PLATAFORMA,
  type UsuariosPlataformaPorta,
} from '../portas/usuarios-plataforma.porta';
import {
  ObterUsuarioPlataformaCasoDeUso,
  type UsuarioPlataformaDetalhe,
} from './obter-usuario-plataforma.caso-de-uso';

/**
 * RF17 e RF18: bloqueia (encerrando as sessões) ou desbloqueia o usuário com motivo pela 002, que
 * recusa o próprio autor e perfis de plataforma (`PLATAFORMA_USUARIO_PROTEGIDO`) e audita
 * `plataforma.usuario_bloqueado`/`_desbloqueado`.
 */
@Injectable()
export class AlterarBloqueioUsuarioCasoDeUso {
  constructor(
    @Inject(USUARIOS_PLATAFORMA) private readonly usuarios: UsuariosPlataformaPorta,
    private readonly obter: ObterUsuarioPlataformaCasoDeUso,
  ) {}

  async executar(entrada: {
    usuarioId: string;
    bloquear: boolean;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<UsuarioPlataformaDetalhe> {
    const dados = {
      usuarioId: entrada.usuarioId,
      motivo: motivoValidado(entrada.motivo),
      ator: entrada.ator,
    };
    const existe = entrada.bloquear
      ? await this.usuarios.bloquear(dados)
      : await this.usuarios.desbloquear(dados);
    if (!existe) throw PlataformaErros.usuarioNaoEncontrado();
    return this.obter.executar({ usuarioId: entrada.usuarioId });
  }
}
