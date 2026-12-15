import { Inject, Injectable } from '@nestjs/common';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { META_GRAPH, type MetaGraphPorta } from '../portas/meta-graph.porta';
import {
  TENTATIVA_CONEXAO_META,
  type TentativaConexaoMeta,
  type TentativaConexaoMetaPorta,
} from '../portas/tentativa-conexao-meta.porta';

/** Tempo para a pessoa entrar no Facebook e marcar as BMs. */
export const VALIDADE_CONEXAO_META_SEGUNDOS = 600;

/** Começa o login da Meta (RF03): guarda o `state` e devolve a URL para o app abrir. */
@Injectable()
export class IniciarConexaoMetaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(META_GRAPH) private readonly graph: MetaGraphPorta,
    @Inject(TENTATIVA_CONEXAO_META) private readonly tentativas: TentativaConexaoMetaPorta,
  ) {}

  async executar(entrada: TentativaConexaoMeta): Promise<{ url: string }> {
    exigirMetaHabilitada(this.opcoes);
    const estado = await this.tentativas.criar(entrada, VALIDADE_CONEXAO_META_SEGUNDOS);
    return { url: this.graph.urlLogin(estado) };
  }
}
