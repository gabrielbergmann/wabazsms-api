import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import {
  CODIGO_RECUPERACAO_REPOSITORIO,
  type CodigoRecuperacaoRepositorio,
} from '../portas/codigo-recuperacao.repositorio';
import {
  EMAIL_TRANSACIONAL,
  type EmailTransacionalPorta,
} from '../portas/email-transacional.porta';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import {
  type CodigoInformado,
  ConferirCodigoDoisFatoresCasoDeUso,
} from './conferir-codigo-dois-fatores.caso-de-uso';

/** Desativa a 2FA com um código TOTP ou de recuperação válido (RF34 da spec 002). */
@Injectable()
export class DesativarDoisFatoresCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(CODIGO_RECUPERACAO_REPOSITORIO)
    private readonly codigos: CodigoRecuperacaoRepositorio,
    @Inject(EMAIL_TRANSACIONAL) private readonly emails: EmailTransacionalPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly conferirCodigo: ConferirCodigoDoisFatoresCasoDeUso,
  ) {}

  async executar(entrada: CodigoInformado & { usuarioId: string; ip: string }): Promise<void> {
    const usuario = await this.usuarios.buscarPorId(entrada.usuarioId);
    if (usuario === null) throw IdentidadeErros.naoAutenticado();
    const fator = await this.fatores.buscarPorUsuario(usuario.id);
    if (fator?.ativadoEm == null) throw IdentidadeErros.segundoFatorInativo();
    if (!(await this.conferirCodigo.executar(usuario.id, entrada))) {
      throw IdentidadeErros.codigoDoisFatoresInvalido();
    }

    await this.transacao.emTransacao(async () => {
      await this.fatores.removerDoUsuario(usuario.id);
      await this.codigos.removerDoUsuario(usuario.id);
      await this.auditoria.registrar({
        acao: 'usuario.dois_fatores_desativado',
        atorTipo: 'USUARIO',
        atorId: usuario.id,
        recursoTipo: 'usuario',
        recursoId: usuario.id,
        ip: entrada.ip,
      });
    });

    await this.emails.enfileirar({
      modelo: 'DOIS_FATORES_ALTERADO',
      para: usuario.email,
      idAssunto: this.geradorId.gerar(),
      nome: usuario.nome,
      acao: 'DESATIVADA',
    });
  }
}
