import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { ErroProvedor } from '../../dominio/erro-provedor';

/** Recorte do logger usado nas chamadas (o `PinoLogger` atende). */
export interface RegistroChamadas {
  info(dados: Record<string, unknown>, mensagem: string): void;
  warn(dados: Record<string, unknown>, mensagem: string): void;
}

export interface RequisicaoProvedor {
  operacao: string;
  metodo: 'GET' | 'POST';
  url: URL;
  cabecalhos?: Record<string, string>;
  corpoJson?: unknown;
  timeoutMs: number;
}

export interface RespostaProvedor {
  status: number;
  texto: string;
}

/**
 * Chamada HTTP a um fornecedor com `fetch` nativo e tempo limite (`AbortSignal.timeout`).
 * Nunca registra URL, query ou cabeçalho (RNF03): só provedor, operação, status e duração.
 * Falha de rede ou tempo esgotado vira `ErroProvedor` `INDISPONIVEL`.
 */
export class ClienteHttpProvedor {
  constructor(
    private readonly provedor: CodigoProvedor,
    private readonly registro: RegistroChamadas,
  ) {}

  async requisitar(requisicao: RequisicaoProvedor): Promise<RespostaProvedor> {
    const inicio = performance.now();
    const cabecalhos: Record<string, string> = { accept: 'application/json, text/plain' };
    if (requisicao.corpoJson !== undefined) cabecalhos['content-type'] = 'application/json';
    try {
      const resposta = await fetch(requisicao.url, {
        method: requisicao.metodo,
        headers: { ...cabecalhos, ...requisicao.cabecalhos },
        ...(requisicao.corpoJson === undefined
          ? {}
          : { body: JSON.stringify(requisicao.corpoJson) }),
        signal: AbortSignal.timeout(requisicao.timeoutMs),
        redirect: 'error',
      });
      const texto = await resposta.text();
      this.registro.info(
        {
          provedor: this.provedor,
          operacao: requisicao.operacao,
          status: resposta.status,
          duracaoMs: Math.round(performance.now() - inicio),
        },
        'chamada ao provedor',
      );
      return { status: resposta.status, texto };
    } catch (erro) {
      const codigoErro = nomeDoErro(erro);
      const tempoEsgotado = codigoErro === 'TimeoutError';
      this.registro.warn(
        {
          provedor: this.provedor,
          operacao: requisicao.operacao,
          duracaoMs: Math.round(performance.now() - inicio),
          tempoEsgotado,
          codigoErro,
        },
        'falha de rede na chamada ao provedor',
      );
      throw new ErroProvedor({
        provedor: this.provedor,
        operacao: requisicao.operacao,
        categoria: 'INDISPONIVEL',
        detalhe: tempoEsgotado ? 'tempo esgotado' : 'falha de rede',
        tempoEsgotado,
      });
    }
  }

  /**
   * Erro já traduzido, registrado só com o prefixo do detalhe (antes de `:`): respostas como
   * `STATUS_X:<codigo>` nunca levam o código ao log (RNF03).
   */
  falha(operacao: string, categoria: ErroProvedor['categoria'], detalhe: string): ErroProvedor {
    const resumo = (detalhe.split(':')[0] ?? '').slice(0, 60);
    this.registro.warn(
      { provedor: this.provedor, operacao, categoria, detalhe: resumo },
      'resposta de erro do provedor',
    );
    return new ErroProvedor({ provedor: this.provedor, operacao, categoria, detalhe: resumo });
  }
}

/** Erros HTTP comuns a todos os fornecedores. `null` = seguir lendo o corpo. */
export function categoriaPorStatus(status: number): ErroProvedor['categoria'] | null {
  if (status === 401 || status === 403 || status === 456) return 'CREDENCIAL_INVALIDA';
  if (status === 429) return 'LIMITE';
  if (status >= 500) return 'INDISPONIVEL';
  return null;
}

/**
 * Nome do erro lançado pelo `fetch` (`TimeoutError`, `TypeError`...). Lido pela propriedade:
 * o `DOMException` do tempo limite pode vir de outro realm e falhar no `instanceof Error`.
 */
function nomeDoErro(erro: unknown): string {
  if (typeof erro !== 'object' || erro === null || !('name' in erro)) return 'desconhecido';
  return typeof erro.name === 'string' ? erro.name : 'desconhecido';
}

/** JSON do corpo ou `undefined` se não for JSON. */
export function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}
