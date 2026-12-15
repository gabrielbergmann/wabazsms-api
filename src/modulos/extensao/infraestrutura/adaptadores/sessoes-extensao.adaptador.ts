import { Injectable } from '@nestjs/common';
import { AbrirSessaoExtensaoCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/abrir-sessao-extensao.caso-de-uso';
import { EncerrarSessaoCasoDeUso } from '../../../identidade/aplicacao/casos-de-uso/encerrar-sessao.caso-de-uso';
import type {
  AberturaSessaoExtensao,
  SessaoExtensao,
  SessoesExtensaoPorta,
} from '../../aplicacao/portas/sessoes-extensao.porta';

/** Sessões da extensão pelos casos de uso da identidade (mesmo repositório e índice, ADR-003). */
@Injectable()
export class SessoesExtensaoAdaptador implements SessoesExtensaoPorta {
  constructor(
    private readonly abrirSessao: AbrirSessaoExtensaoCasoDeUso,
    private readonly encerrarSessao: EncerrarSessaoCasoDeUso,
  ) {}

  abrir(entrada: AberturaSessaoExtensao): Promise<SessaoExtensao | null> {
    return this.abrirSessao.executar(entrada);
  }

  async encerrar(entrada: {
    usuarioId: string;
    sessaoId: string;
  }): Promise<{ extensaoId: string | null }> {
    const { extensaoId } = await this.encerrarSessao.executar(entrada);
    return { extensaoId };
  }
}
