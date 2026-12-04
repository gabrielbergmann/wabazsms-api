import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { codificarBase32 } from '../../dominio/base32';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { montarUriOtpauth, TOTP_SEGREDO_BYTES } from '../../dominio/totp';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { contextoSegredoTotp } from './conferir-codigo-dois-fatores.caso-de-uso';

export interface ConfiguracaoDoisFatores {
  segredoBase32: string;
  otpauthUri: string;
}

/** Gera um segredo TOTP novo, guardado cifrado como pendente (RF32 da spec 002). */
@Injectable()
export class ConfigurarDoisFatoresCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {}

  async executar(entrada: { usuarioId: string }): Promise<ConfiguracaoDoisFatores> {
    const usuario = await this.usuarios.buscarPorId(entrada.usuarioId);
    if (usuario === null) throw IdentidadeErros.naoAutenticado();
    const existente = await this.fatores.buscarPorUsuario(usuario.id);
    if (existente?.ativadoEm != null) throw IdentidadeErros.segundoFatorJaAtivo();

    const segredoBase32 = codificarBase32(this.geradorToken.bytesAleatorios(TOTP_SEGREDO_BYTES));
    await this.fatores.salvar({
      id: existente?.id ?? this.geradorId.gerar(),
      usuarioId: usuario.id,
      segredoCifrado: this.cifrador.cifrar(segredoBase32, contextoSegredoTotp(usuario.id)),
      ativadoEm: null,
      ultimoPassoUsado: null,
      atualizadoEm: this.relogio.agora(),
    });
    return {
      segredoBase32,
      otpauthUri: montarUriOtpauth(this.opcoes.emissorDoisFatores, usuario.email, segredoBase32),
    };
  }
}
