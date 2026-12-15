import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  type AutorizacaoExtensao,
  montarEnderecoRetorno,
  VALIDADE_AUTORIZACAO_SEGUNDOS,
} from '../../dominio/autorizacao-extensao';
import { ExtensaoErros } from '../../dominio/extensao.erros';
import { OPCOES_EXTENSAO, type OpcoesExtensao } from '../opcoes-extensao';
import {
  AUTORIZACAO_EXTENSAO_REPOSITORIO,
  type AutorizacaoExtensaoRepositorio,
} from '../portas/autorizacao-extensao.repositorio';
import { SEGREDOS_EXTENSAO, type SegredosExtensaoPorta } from '../portas/segredos-extensao.porta';

export interface AutorizarExtensaoEntrada extends AutorizacaoExtensao {
  /** Valor da extensão que volta no endereço, para ela reconhecer o próprio pedido. */
  estado: string;
}

/**
 * RF01 e RF02: cria o código de uso único que a extensão troca pelo token. Só o hash é
 * guardado; o código existe apenas no endereço de retorno.
 */
@Injectable()
export class AutorizarExtensaoCasoDeUso {
  constructor(
    @Inject(AUTORIZACAO_EXTENSAO_REPOSITORIO)
    private readonly autorizacoes: AutorizacaoExtensaoRepositorio,
    @Inject(SEGREDOS_EXTENSAO) private readonly segredos: SegredosExtensaoPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_EXTENSAO) private readonly opcoes: OpcoesExtensao,
  ) {}

  async executar(
    entrada: AutorizarExtensaoEntrada,
  ): Promise<{ enderecoRetorno: string; expiraEm: Date }> {
    const { estado, ...autorizacao } = entrada;
    const { extensaoId } = autorizacao;
    if (!this.opcoes.idsAceitos.includes(extensaoId)) {
      throw ExtensaoErros.naoReconhecida(extensaoId);
    }
    const { codigo, hash } = this.segredos.gerarCodigo();
    await this.autorizacoes.salvar(hash, autorizacao, VALIDADE_AUTORIZACAO_SEGUNDOS);
    return {
      enderecoRetorno: montarEnderecoRetorno({ extensaoId, codigo, estado }),
      expiraEm: new Date(this.relogio.agora().getTime() + VALIDADE_AUTORIZACAO_SEGUNDOS * 1000),
    };
  }
}
