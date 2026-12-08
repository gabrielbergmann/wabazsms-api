import type { CarteiraRepositorio } from '../../src/modulos/carteira/aplicacao/portas/carteira.repositorio';
import type {
  FiltroLancamentos,
  LancamentoRepositorio,
  PaginaLancamentos,
  SomaLancamentos,
} from '../../src/modulos/carteira/aplicacao/portas/lancamento.repositorio';
import type { TermosAceiteRepositorio } from '../../src/modulos/carteira/aplicacao/portas/termos-aceite.repositorio';
import type { OpcoesCarteira } from '../../src/modulos/carteira/aplicacao/opcoes-carteira';
import { Carteira, carteiraVazia } from '../../src/modulos/carteira/dominio/carteira.entidade';
import type { Lancamento } from '../../src/modulos/carteira/dominio/lancamento.entidade';
import {
  ehMesmaReferencia,
  type ReferenciaLancamento,
} from '../../src/modulos/carteira/dominio/referencia-lancamento';
import type { AceiteTermos } from '../../src/modulos/carteira/dominio/termos';

export function opcoesCarteira(mudancas: Partial<OpcoesCarteira> = {}): OpcoesCarteira {
  return {
    termosVersaoAtual: '2026-12-03',
    termosUrl: 'https://wabazsms.localhost/termos',
    exportacaoMaximoLinhas: 50000,
    ...mudancas,
  };
}

/**
 * Livro-caixa em memória com as mesmas regras do banco: único por (tipo, referência), menos
 * `ESTORNO` (spec 010, ADR-004), e por (carteira, sequência); a carteira é lida do último
 * lançamento, como no repositório Prisma.
 */
export class LivroCaixaMemoria implements LancamentoRepositorio, CarteiraRepositorio {
  readonly lancamentos: Lancamento[] = [];
  readonly carteiras = new Map<string, { id: string; criadaEm: Date }>();
  /** Lote do `percorrerEmLotes` lido por último (para conferir o tamanho). */
  tamanhosLidos: number[] = [];

  obterOuCriarBloqueada(organizacaoId: string, idSeNova: string, agora: Date): Promise<Carteira> {
    if (!this.carteiras.has(organizacaoId)) {
      this.carteiras.set(organizacaoId, { id: idSeNova, criadaEm: agora });
    }
    return Promise.resolve(this.carteiraDe(organizacaoId));
  }

  obter(organizacaoId: string): Promise<Carteira | null> {
    return Promise.resolve(
      this.carteiras.has(organizacaoId) ? this.carteiraDe(organizacaoId) : null,
    );
  }

  inserir(novos: readonly Lancamento[]): Promise<void> {
    for (const novo of novos) {
      const props = novo.paraProps();
      const repetido = this.lancamentos.some((lancamento) => {
        const outro = lancamento.paraProps();
        return (
          (props.tipo !== 'ESTORNO' &&
            outro.tipo === props.tipo &&
            ehMesmaReferencia(outro.referencia, props.referencia)) ||
          (outro.carteiraId === props.carteiraId && outro.sequencia === props.sequencia)
        );
      });
      if (repetido) return Promise.reject(new Error('violação de unicidade no livro-caixa'));
      this.lancamentos.push(novo);
    }
    return Promise.resolve();
  }

  daReferencia(referencia: ReferenciaLancamento): Promise<Lancamento[]> {
    return Promise.resolve(
      this.lancamentos.filter((lancamento) =>
        ehMesmaReferencia(lancamento.paraProps().referencia, referencia),
      ),
    );
  }

  listar(filtro: FiltroLancamentos, pagina: number, tamanho: number): Promise<PaginaLancamentos> {
    const filtrados = this.filtrar(filtro);
    const inicio = (pagina - 1) * tamanho;
    return Promise.resolve({
      itens: filtrados.slice(inicio, inicio + tamanho),
      total: filtrados.length,
    });
  }

  contar(filtro: FiltroLancamentos): Promise<number> {
    return Promise.resolve(this.filtrar(filtro).length);
  }

  somarPeriodo(inicio: Date, fim: Date): Promise<SomaLancamentos[]> {
    const somas = new Map<string, SomaLancamentos>();
    for (const lancamento of this.lancamentos) {
      const props = lancamento.paraProps();
      if (!['CAPTURA', 'ESTORNO', 'AJUSTE'].includes(props.tipo)) continue;
      if (props.criadoEm < inicio || props.criadoEm >= fim) continue;
      const credito = props.efeitoDisponivel.ehPositivo();
      const chave = `${props.tipo}:${props.referencia.tipo}:${String(credito)}`;
      const atual = somas.get(chave);
      somas.set(chave, {
        tipo: props.tipo,
        referenciaTipo: props.referencia.tipo,
        credito,
        total: atual === undefined ? props.valor : atual.total.somar(props.valor),
      });
    }
    return Promise.resolve([...somas.values()]);
  }

  async *percorrerEmLotes(
    filtro: FiltroLancamentos,
    tamanhoLote: number,
  ): AsyncIterable<Lancamento[]> {
    const filtrados = this.filtrar(filtro);
    for (let inicio = 0; inicio < filtrados.length; inicio += tamanhoLote) {
      const lote = filtrados.slice(inicio, inicio + tamanhoLote);
      this.tamanhosLidos.push(lote.length);
      yield await Promise.resolve(lote);
    }
  }

  saldoDe(organizacaoId: string): { disponivel: bigint; reservado: bigint } {
    const carteira = this.carteiraDe(organizacaoId);
    return {
      disponivel: carteira.saldoDisponivel.centavos,
      reservado: carteira.saldoReservado.centavos,
    };
  }

  private carteiraDe(organizacaoId: string): Carteira {
    const dados = this.carteiras.get(organizacaoId);
    if (dados === undefined) throw new Error(`carteira inexistente: ${organizacaoId}`);
    const ultimo = this.lancamentos
      .filter((lancamento) => lancamento.carteiraId === dados.id)
      .map((lancamento) => lancamento.paraProps())
      .sort((a, b) => Number(b.sequencia - a.sequencia))[0];
    if (ultimo === undefined) return carteiraVazia(dados.id, organizacaoId);
    return Carteira.reconstituir({
      id: dados.id,
      organizacaoId,
      saldoDisponivel: ultimo.saldoDisponivelApos,
      saldoReservado: ultimo.saldoReservadoApos,
      sequencia: ultimo.sequencia,
    });
  }

  private filtrar(filtro: FiltroLancamentos): Lancamento[] {
    return this.lancamentos
      .map((lancamento) => ({ lancamento, props: lancamento.paraProps() }))
      .filter(
        ({ props }) =>
          props.organizacaoId === filtro.organizacaoId &&
          (filtro.tipos.length === 0 || filtro.tipos.includes(props.tipo)) &&
          (filtro.inicio === null || props.criadoEm >= filtro.inicio) &&
          (filtro.fim === null || props.criadoEm < filtro.fim),
      )
      .sort((a, b) => Number(b.props.sequencia - a.props.sequencia))
      .map(({ lancamento }) => lancamento);
  }
}

export class TermosAceiteMemoria implements TermosAceiteRepositorio {
  readonly aceites: AceiteTermos[] = [];

  registrar(aceite: AceiteTermos): Promise<boolean> {
    if (this.aceites.some((a) => a.usuarioId === aceite.usuarioId && a.versao === aceite.versao)) {
      return Promise.resolve(false);
    }
    this.aceites.push(aceite);
    return Promise.resolve(true);
  }

  aceitou(usuarioId: string, versao: string): Promise<boolean> {
    return Promise.resolve(
      this.aceites.some((aceite) => aceite.usuarioId === usuarioId && aceite.versao === versao),
    );
  }
}
