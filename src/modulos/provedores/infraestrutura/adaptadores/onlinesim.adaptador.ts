import { z } from 'zod';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type {
  CapacidadesProvedor,
  EstadoConsultado,
  NumeroComprado,
  OfertaConsultada,
  ProvedorNumerosPorta,
  ResultadoCancelamentoProvedor,
} from '../../aplicacao/portas/provedor-numeros.porta';
import type { CategoriaErroProvedor } from '../../dominio/erro-provedor';
import { decimalParaCentavos, normalizarTelefoneBrasil } from '../../dominio/valores-fornecedor';
import type { ConfiguracaoOnlineSim } from '../configuracao/configuracao-provedores';
import {
  categoriaPorStatus,
  type ClienteHttpProvedor,
  lerJson,
} from '../http/cliente-http-provedor';
import type { TemposChamada } from './tempos-chamada';

/** Erros documentados da OnlineSim (lista "não fechada": o resto é desconhecido). */
const ERROS: Readonly<Record<string, CategoriaErroProvedor>> = {
  NO_NUMBER: 'SEM_NUMERO',
  WARNING_LOW_BALANCE: 'SEM_SALDO',
  TRY_AGAIN_LATER: 'LIMITE',
  INTERVAL_CONCURRENT_REQUESTS_ERROR: 'LIMITE',
  ERROR_WRONG_KEY: 'CREDENCIAL_INVALIDA',
  ACCOUNT_BLOCKED: 'CREDENCIAL_INVALIDA',
  ACCOUNT_CLEANED: 'CREDENCIAL_INVALIDA',
  USER_NOT_ACTIVATED: 'CREDENCIAL_INVALIDA',
  API_ACCESS_DISABLED: 'CREDENCIAL_INVALIDA',
  API_ACCESS_IP: 'CREDENCIAL_INVALIDA',
};
const OPERACAO_ENCERRADA = new Set(['ERROR_NO_OPERATIONS', 'ERROR_NO_ITEMS', 'ERROR_WRONG_TZID']);
const AGUARDANDO = new Set(['TZ_NUM_WAIT', 'TZ_NUM_PREPARE', 'TZ_INPOOL']);

const resposta = z.union([z.number(), z.string()]);
const estatisticas = z.object({
  services: z.record(
    z.string(),
    z.object({
      slug: z.string().optional(),
      count: z.union([z.number(), z.string()]),
      price: z.union([z.number(), z.string()]),
    }),
  ),
});
const compra = z.object({ response: resposta, tzid: z.union([z.number(), z.string()]).optional() });
const operacao = z.object({
  tzid: z.union([z.number(), z.string()]),
  response: z.string(),
  msg: z.union([z.string(), z.boolean(), z.null(), z.array(z.unknown())]).optional(),
  number: z.string().nullish(),
  sum: z.union([z.number(), z.string()]).nullish(),
});
const saldo = z.object({
  response: resposta,
  balance: z.union([z.number(), z.string()]),
  zbalance: z.union([z.number(), z.string()]).optional(),
});

/**
 * OnlineSim (`<metodo>.php` com `Bearer`, campo `response`: `1` em sucesso). Preços em dólar.
 * Sem novo SMS; cancelar e concluir usam `setOperationOk` (cancelar com `ban=1`, que recusa
 * com `"0"` quando já há SMS). Estados por `getState` com `message_to_code=1`.
 */
export class OnlineSimAdaptador implements ProvedorNumerosPorta {
  readonly codigo = 'ONLINESIM' as const;

  constructor(
    private readonly configuracao: ConfiguracaoOnlineSim,
    private readonly chave: string,
    private readonly caps: CapacidadesProvedor,
    private readonly http: ClienteHttpProvedor,
    private readonly tempos: TemposChamada,
  ) {}

  capacidades(): CapacidadesProvedor {
    return this.caps;
  }

  async consultarOferta(): Promise<OfertaConsultada> {
    const { servico, pais } = this.exigirServico('oferta');
    const dados = await this.chamar('oferta', 'getNumbersStats', {
      country: pais,
      service: servico,
    });
    const lido = estatisticas.safeParse(dados);
    if (!lido.success) throw this.http.falha('oferta', 'RESPOSTA_DESCONHECIDA', 'getNumbersStats');
    const item =
      lido.data.services[`service_${servico}`] ??
      Object.values(lido.data.services).find((linha) => linha.slug === servico);
    if (item === undefined) {
      return {
        disponivel: false,
        quantidade: 0,
        custo: Dinheiro.zero('USD'),
        custoPremium: null,
        taxaDeclarada: null,
      };
    }
    const quantidade = Number(item.count);
    const custo = decimalParaCentavos(item.price, 'cima');
    if (custo === null || !Number.isInteger(quantidade)) {
      throw this.http.falha('oferta', 'RESPOSTA_DESCONHECIDA', 'getNumbersStats');
    }
    return {
      disponivel: quantidade > 0,
      quantidade,
      custo: Dinheiro.deCentavos(custo, 'USD'),
      custoPremium: null,
      taxaDeclarada: null,
    };
  }

  async comprarNumero(): Promise<NumeroComprado> {
    const { servico, pais } = this.exigirServico('compra');
    const dados = await this.chamar(
      'compra',
      'getNum',
      { service: servico, country: pais, number: 1 },
      this.tempos.compraTimeoutMs,
    );
    const lida = compra.safeParse(dados);
    if (!lida.success || lida.data.tzid === undefined) {
      throw this.http.falha('compra', 'RESPOSTA_DESCONHECIDA', 'getNum');
    }
    const referencia = String(lida.data.tzid);
    // O número não vem garantido na resposta do getNum (guia): lê em getState.
    const operacaoLida = await this.lerOperacao('compra', referencia, { number: 1 });
    const telefone = normalizarTelefoneBrasil(operacaoLida?.number ?? '');
    if (telefone === null) throw this.http.falha('compra', 'RESPOSTA_DESCONHECIDA', 'getState');
    const custo =
      operacaoLida?.sum === null || operacaoLida?.sum === undefined
        ? null
        : decimalParaCentavos(operacaoLida.sum, 'cima');
    return {
      referenciaExterna: referencia,
      numeroTelefone: telefone,
      operadora: null,
      custo: custo === null ? null : Dinheiro.deCentavos(custo, 'USD'),
    };
  }

  async consultarEstado(referenciaExterna: string): Promise<EstadoConsultado> {
    const lida = await this.lerOperacao('estado', referenciaExterna, { message_to_code: 1 });
    if (lida === null) return { tipo: 'ENCERRADA_PELO_PROVEDOR' };
    const codigo = typeof lida.msg === 'string' ? lida.msg.trim() : '';
    if (codigo !== '') return { tipo: 'CODIGO_RECEBIDO', codigo, textoSms: null };
    if (lida.response === 'TZ_NUM_ANSWER' || AGUARDANDO.has(lida.response)) {
      return { tipo: 'AGUARDANDO_CODIGO' };
    }
    if (lida.response.startsWith('TZ_OVER')) return { tipo: 'ENCERRADA_PELO_PROVEDOR' };
    throw this.http.falha('estado', 'RESPOSTA_DESCONHECIDA', lida.response);
  }

  pedirNovoSms(): Promise<void> {
    return Promise.reject(this.http.falha('novo_sms', 'RESPOSTA_DESCONHECIDA', 'nao suportado'));
  }

  async concluir(referenciaExterna: string): Promise<void> {
    const dados = await this.chamarSemErro('concluir', 'setOperationOk', {
      tzid: referenciaExterna,
    });
    const codigo = codigoResposta(dados);
    if (codigo === '1' || OPERACAO_ENCERRADA.has(codigo)) return;
    throw this.http.falha('concluir', ERROS[codigo] ?? 'RESPOSTA_DESCONHECIDA', codigo);
  }

  async cancelar(referenciaExterna: string): Promise<ResultadoCancelamentoProvedor> {
    const dados = await this.chamarSemErro('cancelar', 'setOperationOk', {
      tzid: referenciaExterna,
      ban: 1,
    });
    const codigo = codigoResposta(dados);
    if (codigo === '1' || OPERACAO_ENCERRADA.has(codigo)) return 'CANCELADA';
    if (codigo === 'NO_COMPLETE_TZID') return 'AINDA_NAO_PERMITIDO';
    if (codigo === '0') return 'CODIGO_JA_RECEBIDO';
    throw this.http.falha('cancelar', ERROS[codigo] ?? 'RESPOSTA_DESCONHECIDA', codigo);
  }

  async consultarSaldo(): Promise<Dinheiro> {
    const lido = saldo.safeParse(await this.chamar('saldo', 'getBalance', {}));
    const total = lido.success ? decimalParaCentavos(lido.data.balance, 'baixo') : null;
    const congelado = lido.success ? decimalParaCentavos(lido.data.zbalance ?? 0, 'cima') : null;
    if (total === null || congelado === null) {
      throw this.http.falha('saldo', 'RESPOSTA_DESCONHECIDA', 'getBalance');
    }
    // Disponível = saldo − valor congelado em operações abertas.
    return Dinheiro.deCentavos(total - congelado, 'USD');
  }

  private exigirServico(operacao: string): { servico: string; pais: number } {
    const { servico, pais } = this.configuracao;
    if (servico === undefined || pais === undefined) {
      throw this.http.falha(operacao, 'RESPOSTA_DESCONHECIDA', 'servico e pais nao configurados');
    }
    return { servico, pais };
  }

  /** Operação pelo `tzid`; `null` se o fornecedor diz que ela não existe mais. */
  private async lerOperacao(
    nomeOperacao: string,
    tzid: string,
    extras: Record<string, string | number>,
  ): Promise<z.output<typeof operacao> | null> {
    const dados = await this.chamarSemErro(nomeOperacao, 'getState', { tzid, ...extras });
    if (!Array.isArray(dados)) {
      const codigo = codigoResposta(dados);
      if (OPERACAO_ENCERRADA.has(codigo)) return null;
      throw this.http.falha(
        nomeOperacao,
        ERROS[codigo] ?? 'RESPOSTA_DESCONHECIDA',
        codigo || 'getState',
      );
    }
    const lista = z.array(operacao).safeParse(dados);
    if (!lista.success) throw this.http.falha(nomeOperacao, 'RESPOSTA_DESCONHECIDA', 'getState');
    return lista.data.find((item) => String(item.tzid) === tzid) ?? null;
  }

  /** Chamada que exige `response` 1 (ou objeto sem `response`, como `getNumbersStats`). */
  private async chamar(
    operacao: string,
    metodo: string,
    parametros: Record<string, string | number>,
    timeoutMs?: number,
  ): Promise<unknown> {
    const dados = await this.chamarSemErro(operacao, metodo, parametros, timeoutMs);
    const lida = z.object({ response: resposta.optional() }).safeParse(dados);
    if (!lida.success) throw this.http.falha(operacao, 'RESPOSTA_DESCONHECIDA', metodo);
    const codigo = lida.data.response === undefined ? '1' : String(lida.data.response);
    if (codigo !== '1')
      throw this.http.falha(operacao, ERROS[codigo] ?? 'RESPOSTA_DESCONHECIDA', codigo);
    return dados;
  }

  /** Faz a chamada e trata só os erros HTTP; o corpo JSON volta para quem chamou decidir. */
  private async chamarSemErro(
    operacao: string,
    metodo: string,
    parametros: Record<string, string | number>,
    timeoutMs: number = this.tempos.timeoutMs,
  ): Promise<unknown> {
    const url = new URL(`${this.configuracao.urlBase.replace(/\/$/, '')}/${metodo}.php`);
    for (const [nome, valor] of Object.entries(parametros))
      url.searchParams.set(nome, String(valor));
    const respostaHttp = await this.http.requisitar({
      operacao,
      metodo: 'GET',
      url,
      cabecalhos: { authorization: `Bearer ${this.chave}` },
      timeoutMs,
    });
    const categoria = categoriaPorStatus(respostaHttp.status);
    if (categoria !== null)
      throw this.http.falha(operacao, categoria, `HTTP ${String(respostaHttp.status)}`);
    const dados = lerJson(respostaHttp.texto);
    if (respostaHttp.status >= 400 || dados === undefined) {
      throw this.http.falha(
        operacao,
        'RESPOSTA_DESCONHECIDA',
        `HTTP ${String(respostaHttp.status)}`,
      );
    }
    return dados;
  }
}

/** Valor de `response` (ou a própria resposta, quando vem solta como `"0"`), em texto. */
function codigoResposta(dados: unknown): string {
  if (typeof dados === 'number' || typeof dados === 'string') return String(dados);
  const lida = z.object({ response: resposta }).safeParse(dados);
  return lida.success ? String(lida.data.response) : '';
}
