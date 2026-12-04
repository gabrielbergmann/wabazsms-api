import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { decodificarBase32 } from '../../dominio/base32';
import { CodigoRecuperacao } from '../../dominio/codigo-recuperacao.valor';
import { Totp } from '../../dominio/totp';
import {
  CODIGO_RECUPERACAO_REPOSITORIO,
  type CodigoRecuperacaoRepositorio,
} from '../portas/codigo-recuperacao.repositorio';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatores,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { HASHER_SENHA, type HasherSenhaPorta } from '../portas/hasher-senha.porta';
import { HMAC_PORTA, type HmacPorta } from '../portas/hmac.porta';

export interface CodigoInformado {
  codigo?: string | undefined;
  codigoRecuperacao?: string | undefined;
}

/** Contexto do AAD do segredo TOTP: amarra o segredo ao usuário dono dele. */
export const contextoSegredoTotp = (usuarioId: string): string => `totp:${usuarioId}`;

/** Decifra o segredo do fator e confere o código TOTP (sem gravar nada). */
export function passoTotpAceito(
  dependencias: { cifrador: Cifrador; totp: Totp },
  fator: FatorDoisFatores,
  codigo: string,
  agora: Date,
): bigint | null {
  const base32 = dependencias.cifrador.decifrar(
    fator.segredoCifrado,
    contextoSegredoTotp(fator.usuarioId),
  );
  const segredo = decodificarBase32(base32);
  if (segredo === null) return null;
  return dependencias.totp.verificar(segredo, codigo, agora, fator.ultimoPassoUsado);
}

/**
 * Confere um código TOTP (com recusa de reuso do mesmo passo, RF35) ou um código de
 * recuperação não usado (marcado como usado). Exige 2FA ativa; devolve `false` se não conferir.
 */
@Injectable()
export class ConferirCodigoDoisFatoresCasoDeUso {
  private readonly totp: Totp;

  constructor(
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(CODIGO_RECUPERACAO_REPOSITORIO)
    private readonly codigos: CodigoRecuperacaoRepositorio,
    @Inject(HASHER_SENHA) private readonly hasher: HasherSenhaPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(HMAC_PORTA) hmac: HmacPorta,
  ) {
    this.totp = new Totp(hmac);
  }

  async executar(usuarioId: string, informado: CodigoInformado): Promise<boolean> {
    if (informado.codigo !== undefined) return this.conferirTotp(usuarioId, informado.codigo);
    if (informado.codigoRecuperacao !== undefined) {
      return this.conferirRecuperacao(usuarioId, informado.codigoRecuperacao);
    }
    return false;
  }

  private conferirTotp(usuarioId: string, codigo: string): Promise<boolean> {
    return this.transacao.emTransacao(async () => {
      const fator = await this.fatores.buscarPorUsuarioComBloqueio(usuarioId);
      if (fator?.ativadoEm == null) return false;
      const agora = this.relogio.agora();
      const passo = passoTotpAceito(
        { cifrador: this.cifrador, totp: this.totp },
        fator,
        codigo,
        agora,
      );
      if (passo === null) return false;
      await this.fatores.salvar({
        ...fator,
        ultimoPassoUsado: passo,
        atualizadoEm: agora,
      });
      return true;
    });
  }

  private async conferirRecuperacao(usuarioId: string, texto: string): Promise<boolean> {
    const codigo = CodigoRecuperacao.normalizar(texto);
    if (codigo === null) return false;
    const fator = await this.fatores.buscarPorUsuario(usuarioId);
    if (fator?.ativadoEm == null) return false;
    for (const guardado of await this.codigos.listarNaoUsados(usuarioId)) {
      if (await this.hasher.verificar(guardado.hash, codigo)) {
        return this.codigos.marcarUsado(guardado.id, this.relogio.agora());
      }
    }
    return false;
  }
}
