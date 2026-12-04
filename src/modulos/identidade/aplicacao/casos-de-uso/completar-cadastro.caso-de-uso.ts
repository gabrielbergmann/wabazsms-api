import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Documento } from '../../../../compartilhado/dominio/documento.valor';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import {
  ORGANIZACAO_INICIAL,
  type OrganizacaoInicialPorta,
} from '../portas/organizacao-inicial.porta';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { criarOrganizacaoInicial } from './confirmar-email.caso-de-uso';

/** Usuário sem documento (veio do Google) informa CPF ou CNPJ (RF31 da spec 002; DP-21). */
@Injectable()
export class CompletarCadastroCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(ORGANIZACAO_INICIAL) private readonly organizacaoInicial: OrganizacaoInicialPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  executar(entrada: { usuarioId: string; documento: string }): Promise<void> {
    const documento = Documento.criar(entrada.documento);
    return this.transacao.emTransacao(async () => {
      const usuario = await this.usuarios.buscarPorIdComBloqueio(entrada.usuarioId);
      if (usuario === null) throw IdentidadeErros.naoAutenticado();
      if (usuario.documento !== null) throw IdentidadeErros.cadastroJaCompleto();

      const ficouCompleto = usuario.completarCadastro(documento, this.relogio.agora());
      await this.usuarios.salvar(usuario);
      if (ficouCompleto) await criarOrganizacaoInicial(this.organizacaoInicial, usuario);
    });
  }
}
