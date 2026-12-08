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
import { ChaveApi, montarChaveApi, prefixoExibido } from '../../dominio/chave-api.entidade';
import { IntegracoesErros } from '../../dominio/integracoes.erros';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../opcoes-integracoes';
import { CHAVE_API_REPOSITORIO, type ChaveApiRepositorio } from '../portas/chave-api.repositorio';
import {
  SEGREDOS_INTEGRACOES,
  type SegredosIntegracoesPorta,
} from '../portas/segredos-integracoes.porta';
import {
  USUARIOS_INTEGRACOES,
  type UsuariosIntegracoesPorta,
} from '../portas/usuarios-integracoes.porta';
import { type ChaveApiVisao, rastreioAuditoria, visaoChave } from './visoes-integracoes';

/** Prefixos sorteados antes de desistir (48 bits: colisão é improvável). */
export const TENTATIVAS_PREFIXO = 3;

export interface EntradaCriarChaveApi {
  organizacaoId: string;
  usuarioId: string;
  nome: string;
  escopos: readonly string[];
  ipsPermitidos?: readonly string[];
  ip?: string;
  rastreio?: string;
}

export interface ChaveApiCriada {
  visao: ChaveApiVisao;
  /** Chave completa: devolvida só nesta resposta e nunca gravada (RF01). */
  chave: string;
}

/** RF01 e RF04: cria a chave, guarda só prefixo e hash, devolve a chave uma única vez. */
@Injectable()
export class CriarChaveApiCasoDeUso {
  constructor(
    @Inject(CHAVE_API_REPOSITORIO) private readonly chaves: ChaveApiRepositorio,
    @Inject(SEGREDOS_INTEGRACOES) private readonly segredos: SegredosIntegracoesPorta,
    @Inject(USUARIOS_INTEGRACOES) private readonly usuarios: UsuariosIntegracoesPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
  ) {}

  async executar(entrada: EntradaCriarChaveApi): Promise<ChaveApiCriada> {
    const segredo = this.segredos.gerarSegredoChave();
    const { chave, prefixo } = await this.transacao.emTransacao(async () => {
      const ativas = await this.chaves.contarAtivasComBloqueio(entrada.organizacaoId);
      if (ativas >= this.opcoes.chavesMaximoPorOrganizacao) {
        throw IntegracoesErros.limiteChaves(this.opcoes.chavesMaximoPorOrganizacao);
      }
      const prefixoLivre = await this.prefixoLivre();
      const nova = ChaveApi.criar({
        id: this.geradorId.gerar(),
        organizacaoId: entrada.organizacaoId,
        nome: entrada.nome,
        prefixo: prefixoLivre,
        hashSegredo: this.segredos.hashSegredoChave(segredo),
        escopos: entrada.escopos,
        ipsPermitidos: entrada.ipsPermitidos ?? [],
        criadaPorUsuarioId: entrada.usuarioId,
        agora: this.relogio.agora(),
      });
      await this.chaves.inserir(nova);
      const props = nova.paraProps();
      await this.auditoria.registrar({
        acao: 'integracoes.chave_criada',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'chave_api',
        recursoId: nova.id,
        ...rastreioAuditoria(entrada),
        dados: {
          nome: props.nome,
          prefixo: prefixoExibido(props.prefixo),
          escopos: [...props.escopos],
          ipsPermitidos: props.ipsPermitidos.paraTextos(),
        },
      });
      return { chave: nova, prefixo: prefixoLivre };
    });
    const nomes = await this.usuarios.nomes([entrada.usuarioId]);
    return { visao: visaoChave(chave, nomes), chave: montarChaveApi(prefixo, segredo) };
  }

  private async prefixoLivre(): Promise<string> {
    for (let tentativa = 1; tentativa <= TENTATIVAS_PREFIXO; tentativa += 1) {
      const prefixo = this.segredos.gerarPrefixoChave();
      if ((await this.chaves.buscarPorPrefixo(prefixo)) === null) return prefixo;
    }
    throw new Error('nenhum prefixo de chave de API livre depois de 3 sorteios');
  }
}
