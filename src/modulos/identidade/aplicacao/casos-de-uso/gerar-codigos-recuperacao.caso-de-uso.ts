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
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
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
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { HASHER_SENHA, type HasherSenhaPorta } from '../portas/hasher-senha.porta';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { ConferirCodigoDoisFatoresCasoDeUso } from './conferir-codigo-dois-fatores.caso-de-uso';
import { gerarCodigosRecuperacao } from './novos-codigos-recuperacao';

/** Gera 10 códigos de recuperação novos e invalida os antigos (RF34 da spec 002). */
@Injectable()
export class GerarCodigosRecuperacaoCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(CODIGO_RECUPERACAO_REPOSITORIO)
    private readonly codigos: CodigoRecuperacaoRepositorio,
    @Inject(HASHER_SENHA) private readonly hasher: HasherSenhaPorta,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(EMAIL_TRANSACIONAL) private readonly emails: EmailTransacionalPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly conferirCodigo: ConferirCodigoDoisFatoresCasoDeUso,
  ) {}

  async executar(entrada: { usuarioId: string; codigo: string; ip: string }): Promise<string[]> {
    const usuario = await this.usuarios.buscarPorId(entrada.usuarioId);
    if (usuario === null) throw IdentidadeErros.naoAutenticado();
    const fator = await this.fatores.buscarPorUsuario(usuario.id);
    if (fator?.ativadoEm == null) throw IdentidadeErros.segundoFatorInativo();
    if (!(await this.conferirCodigo.executar(usuario.id, { codigo: entrada.codigo }))) {
      throw IdentidadeErros.codigoDoisFatoresInvalido();
    }

    const codigos = await gerarCodigosRecuperacao({
      geradorToken: this.geradorToken,
      hasher: this.hasher,
      geradorId: this.geradorId,
    });
    await this.transacao.emTransacao(async () => {
      await this.codigos.substituir(usuario.id, codigos.guardar, this.relogio.agora());
      await this.auditoria.registrar({
        acao: 'usuario.codigos_recuperacao_gerados',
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
      acao: 'CODIGOS_GERADOS',
    });
    return codigos.textos;
  }
}
