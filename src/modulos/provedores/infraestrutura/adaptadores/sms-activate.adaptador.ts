import { z } from 'zod';
import { Dinheiro, type Moeda } from '../../../../compartilhado/dominio/dinheiro';
import type {
  CapacidadesProvedor,
  CompraNumero,
  EstadoConsultado,
  NumeroComprado,
  OfertaConsultada,
  ProvedorNumerosPorta,
  ResultadoCancelamentoProvedor,
} from '../../aplicacao/portas/provedor-numeros.porta';
import { type CategoriaErroProvedor, ErroProvedor } from '../../dominio/erro-provedor';
import { decimalParaCentavos, normalizarTelefoneBrasil } from '../../dominio/valores-fornecedor';
import type { ConfiguracaoSmsActivate } from '../configuracao/configuracao-provedores';
import {
  categoriaPorStatus,
  type ClienteHttpProvedor,
  lerJson,
} from '../http/cliente-http-provedor';
import type { TemposChamada } from './tempos-chamada';

/** Erros gerais do protocolo (guias sms24h e SVN), pelo prefixo antes de `:`. */
const ERROS_GERAIS: Readonly<Record<string, CategoriaErroProvedor>> = {
  BAD_KEY: 'CREDENCIAL_INVALIDA',
  NO_BALANCE: 'SEM_SALDO',
  NO_NUMBERS: 'SEM_NUMERO',
  WRONG_MAX_PRICE: 'SEM_NUMERO',
  REQUEST_LIMIT: 'LIMITE',
  ERROR_SQL: 'INDISPONIVEL',
  ERROR_API: 'INDISPONIVEL',
  BAD_ACTION: 'RESPOSTA_DESCONHECIDA',
  BAD_SERVICE: 'RESPOSTA_DESCONHECIDA',
  BAD_LANG: 'RESPOSTA_DESCONHECIDA',
  WRONG_SERVICE: 'RESPOSTA_DESCONHECIDA',
  WRONG_COUNTRY: 'RESPOSTA_DESCONHECIDA',
  WRONG_OPERATOR: 'RESPOSTA_DESCONHECIDA',
};

/** Ativação inexistente ou vencida: as duas grafias aparecem na documentação. */
const SEM_ATIVACAO = new Set(['NO_ACTIVATION', 'NO_ATIVATION']);
const CANCELAMENTO_CEDO = new Set(['CANNOT_BEFORE_2_MIN', 'EARLY_CANCEL_DENIED']);

const decimal = z.union([z.string(), z.number()]);
const precosCustoContagem = z.object({ cost: decimal, count: z.union([z.number(), z.string()]) });
const precosPrecoQuantidade = z.record(z.string(), z.union([z.number(), z.string()]));
const compraV2 = z.object({
  activationId: z.union([z.string(), z.number()]),
  phoneNumber: z.union([z.string(), z.number()]),
  activationCost: decimal.optional(),
  currency: z.union([z.string(), z.number()]).optional(),
  activationOperator: z.string().nullish(),
});
/** Código ISO 4217 numérico de cada moeda do catálogo. */
const CODIGO_MOEDA: Readonly<Record<Moeda, number>> = { BRL: 986, USD: 840 };
const estatisticas = z.array(
  z.object({
    id: z.string().optional(),
    deliverability: z.union([z.number(), z.string()]).optional(),
  }),
);

/**
 * Protocolo sms-activate (`handler_api`), configurado por instância para sms24h e SVN
 * (ADR-002). Respostas em texto com HTTP 200: a decisão é pela string; texto desconhecido é
 * `RESPOSTA_DESCONHECIDA`. A chave vai na query e por isso a URL nunca é registrada.
 */
export class SmsActivateAdaptador implements ProvedorNumerosPorta {
  constructor(
    readonly codigo: 'SMS24H' | 'SVN',
    private readonly configuracao: ConfiguracaoSmsActivate,
    private readonly chave: string,
    private readonly caps: CapacidadesProvedor,
    private readonly http: ClienteHttpProvedor,
    private readonly tempos: TemposChamada,
  ) {}

  capacidades(): CapacidadesProvedor {
    return this.caps;
  }

  async consultarOferta(): Promise<OfertaConsultada> {
    const { servico, pais } = this.configuracao;
    const texto = await this.chamar('oferta', {
      action: 'getPrices',
      service: servico,
      country: pais,
    });
    const json = lerJson(texto);
    const porPais = objetoOuVazio(json);
    if (porPais === null) throw this.falhaPrecos(`getPrices ${descreverFormato(json)}`);
    const doPais = porPais[String(pais)];
    if (doPais === undefined) return this.semOferta();
    const porServico = objetoOuVazio(doPais);
    if (porServico === null) throw this.falhaPrecos(`getPrices pais ${descreverFormato(doPais)}`);
    const bruto = porServico[servico];
    if (bruto === undefined) return this.semOferta();

    const precos = this.lerPrecos(bruto);
    if (precos === null) throw this.falhaPrecos(`getPrices servico ${descreverFormato(bruto)}`);
    if (precos.custo === null) return this.semOferta();
    return {
      disponivel: precos.quantidade > 0,
      quantidade: precos.quantidade,
      custo: Dinheiro.deCentavos(precos.custo, this.caps.moeda),
      custoPremium: null,
      taxaDeclarada: await this.taxaDeclarada(),
    };
  }

  async comprarNumero(compra: CompraNumero): Promise<NumeroComprado> {
    const { servico, pais, operadora, compraJson, enviaPrecoMaximo } = this.configuracao;
    const parametros: Record<string, string | number> = {
      action: compraJson ? 'getNumberV2' : 'getNumber',
      service: servico,
      country: pais,
      operator: operadora,
    };
    if (enviaPrecoMaximo && compra.custoMaximo !== null) {
      parametros['maxPrice'] = centavosParaDecimal(compra.custoMaximo.centavos);
    }
    const texto = await this.chamar('compra', parametros, this.tempos.compraTimeoutMs);
    return compraJson ? this.lerCompraJson(texto) : this.lerCompraTexto(texto);
  }

  async consultarEstado(referenciaExterna: string): Promise<EstadoConsultado> {
    const texto = await this.chamar('estado', { action: 'getStatus', id: referenciaExterna });
    if (texto === 'STATUS_WAIT_CODE' || texto === 'STATUS_WAIT_RESEND') {
      return { tipo: 'AGUARDANDO_CODIGO' };
    }
    for (const prefixo of ['STATUS_OK:', 'STATUS_WAIT_RETRY:']) {
      if (texto.startsWith(prefixo)) {
        const codigo = texto.slice(prefixo.length).trim();
        if (codigo === '') break;
        return { tipo: 'CODIGO_RECEBIDO', codigo, textoSms: null };
      }
    }
    if (texto === 'STATUS_CANCEL' || SEM_ATIVACAO.has(texto)) {
      return { tipo: 'ENCERRADA_PELO_PROVEDOR' };
    }
    throw this.http.falha('estado', 'RESPOSTA_DESCONHECIDA', texto);
  }

  async pedirNovoSms(referenciaExterna: string): Promise<void> {
    await this.definirStatus('novo_sms', referenciaExterna, 3, new Set(['ACCESS_RETRY_GET']));
  }

  async concluir(referenciaExterna: string): Promise<void> {
    // Ativação já encerrada no fornecedor também conta como concluída (idempotente).
    await this.definirStatus(
      'concluir',
      referenciaExterna,
      6,
      new Set(['ACCESS_ACTIVATION', ...SEM_ATIVACAO]),
    );
  }

  async cancelar(referenciaExterna: string): Promise<ResultadoCancelamentoProvedor> {
    const texto = await this.chamar('cancelar', {
      action: 'setStatus',
      status: 8,
      id: referenciaExterna,
    });
    if (texto === 'ACCESS_CANCEL' || SEM_ATIVACAO.has(texto)) return 'CANCELADA';
    if (CANCELAMENTO_CEDO.has(texto)) return 'AINDA_NAO_PERMITIDO';
    throw this.http.falha('cancelar', 'RESPOSTA_DESCONHECIDA', texto);
  }

  async consultarSaldo(): Promise<Dinheiro> {
    const texto = await this.chamar('saldo', { action: 'getBalance' });
    const valor = texto.startsWith('ACCESS_BALANCE:')
      ? texto.slice('ACCESS_BALANCE:'.length)
      : texto;
    const centavos = decimalParaCentavos(valor, 'baixo');
    if (centavos === null) throw this.http.falha('saldo', 'RESPOSTA_DESCONHECIDA', 'getBalance');
    return Dinheiro.deCentavos(centavos, this.caps.moeda);
  }

  /**
   * Preço e estoque do serviço. Tenta primeiro o formato da configuração e depois o outro: o
   * sms24h documenta `{preço: quantidade}`, mas se declara compatível com o sms-activate, que
   * usa `{cost, count}`. `null` = formato ilegível; `custo` nulo = sem estoque em nenhum preço.
   */
  private lerPrecos(bruto: unknown): { custo: bigint | null; quantidade: number } | null {
    const leitores = [lerCustoContagem, lerPrecoQuantidade];
    if (this.configuracao.formatoPrecos === 'PRECO_QUANTIDADE') leitores.reverse();
    for (const ler of leitores) {
      const lidos = ler(bruto);
      if (lidos !== null) return lidos;
    }
    return null;
  }

  private falhaPrecos(detalhe: string): ErroProvedor {
    return this.http.falha('oferta', 'RESPOSTA_DESCONHECIDA', detalhe);
  }

  private semOferta(): OfertaConsultada {
    return {
      disponivel: false,
      quantidade: 0,
      custo: Dinheiro.zero(this.caps.moeda),
      custoPremium: null,
      taxaDeclarada: null,
    };
  }

  /** Estatística de entrega declarada (SVN). Falha aqui não derruba a oferta. */
  private async taxaDeclarada(): Promise<number | null> {
    if (!this.configuracao.estatisticaEntrega) return null;
    const { servico, pais, operadora } = this.configuracao;
    let texto: string;
    try {
      texto = await this.chamar('estatistica', {
        action: 'getServicesAndCostWithStatistics',
        service: servico,
        country: pais,
        operator: operadora,
      });
    } catch (erro) {
      if (erro instanceof ErroProvedor) return null;
      throw erro;
    }
    const lida = estatisticas.safeParse(lerJson(texto));
    if (!lida.success) return null;
    const item = lida.data.find((linha) => linha.id === servico) ?? lida.data[0];
    const taxa = Number(item?.deliverability);
    return item?.deliverability === undefined || !Number.isFinite(taxa) || taxa < 0 || taxa > 100
      ? null
      : taxa;
  }

  private lerCompraTexto(texto: string): NumeroComprado {
    const [prefixo, referencia, numero] = texto.split(':');
    const telefone = normalizarTelefoneBrasil(numero ?? '');
    if (
      prefixo !== 'ACCESS_NUMBER' ||
      referencia === undefined ||
      referencia === '' ||
      telefone === null
    ) {
      throw this.http.falha('compra', 'RESPOSTA_DESCONHECIDA', texto);
    }
    return {
      referenciaExterna: referencia,
      numeroTelefone: telefone,
      operadora: null,
      custo: null,
    };
  }

  private lerCompraJson(texto: string): NumeroComprado {
    const lida = compraV2.safeParse(lerJson(texto));
    const telefone = lida.success ? normalizarTelefoneBrasil(String(lida.data.phoneNumber)) : null;
    if (!lida.success || telefone === null) {
      throw this.http.falha('compra', 'RESPOSTA_DESCONHECIDA', 'getNumberV2');
    }
    // Custo em outra moeda (ex. rublo, 643) não é gravado: vale o custo da oferta.
    const outraMoeda =
      lida.data.currency !== undefined &&
      Number(lida.data.currency) !== CODIGO_MOEDA[this.caps.moeda];
    const custo =
      lida.data.activationCost === undefined || outraMoeda
        ? null
        : decimalParaCentavos(lida.data.activationCost, 'cima');
    return {
      referenciaExterna: String(lida.data.activationId),
      numeroTelefone: telefone,
      operadora: lida.data.activationOperator ?? null,
      custo: custo === null ? null : Dinheiro.deCentavos(custo, this.caps.moeda),
    };
  }

  private async definirStatus(
    operacao: string,
    referenciaExterna: string,
    status: number,
    aceitas: ReadonlySet<string>,
  ): Promise<void> {
    const texto = await this.chamar(operacao, {
      action: 'setStatus',
      status,
      id: referenciaExterna,
    });
    if (!aceitas.has(texto)) throw this.http.falha(operacao, 'RESPOSTA_DESCONHECIDA', texto);
  }

  /** Faz a chamada e traduz os erros gerais; devolve o texto de sucesso (sem espaços). */
  private async chamar(
    operacao: string,
    parametros: Record<string, string | number>,
    timeoutMs: number = this.tempos.timeoutMs,
  ): Promise<string> {
    const url = new URL(this.configuracao.urlBase);
    url.searchParams.set('api_key', this.chave);
    if (this.configuracao.lang !== undefined) url.searchParams.set('lang', this.configuracao.lang);
    for (const [nome, valor] of Object.entries(parametros))
      url.searchParams.set(nome, String(valor));

    const resposta = await this.http.requisitar({ operacao, metodo: 'GET', url, timeoutMs });
    const categoria = categoriaPorStatus(resposta.status);
    if (categoria !== null)
      throw this.http.falha(operacao, categoria, `HTTP ${String(resposta.status)}`);
    if (resposta.status >= 400) {
      throw this.http.falha(operacao, 'RESPOSTA_DESCONHECIDA', `HTTP ${String(resposta.status)}`);
    }
    const texto = resposta.texto.trim();
    const erro = ERROS_GERAIS[texto.split(':')[0] ?? ''];
    if (erro !== undefined) throw this.http.falha(operacao, erro, texto);
    return texto;
  }
}

/** Centavos em texto decimal com duas casas (`165n` → `"1.65"`), sem ponto flutuante. */
function centavosParaDecimal(centavos: bigint): string {
  return `${(centavos / 100n).toString()}.${(centavos % 100n).toString().padStart(2, '0')}`;
}

/** `{cost, count}` (sms-activate e SVN). Estoque zero mantém o custo. */
function lerCustoContagem(bruto: unknown): { custo: bigint | null; quantidade: number } | null {
  const lido = precosCustoContagem.safeParse(bruto);
  if (!lido.success) return null;
  const custo = decimalParaCentavos(lido.data.cost, 'cima');
  const quantidade = Number(lido.data.count);
  if (custo === null || !Number.isInteger(quantidade) || quantidade < 0) return null;
  return { custo, quantidade };
}

/**
 * `{preço: quantidade}` (sms24h): menor preço com estoque. Chaves que não são preço são
 * ignoradas; sem nenhum par legível, o formato é outro. Objeto vazio = sem estoque.
 */
function lerPrecoQuantidade(bruto: unknown): { custo: bigint | null; quantidade: number } | null {
  const lido = precosPrecoQuantidade.safeParse(bruto);
  if (!lido.success) return null;
  const pares = Object.entries(lido.data);
  let custo: bigint | null = null;
  let quantidade = 0;
  let legiveis = 0;
  for (const [preco, qtd] of pares) {
    const centavos = decimalParaCentavos(preco, 'cima');
    const disponiveis = Number(qtd);
    if (centavos === null || !Number.isInteger(disponiveis) || disponiveis < 0) continue;
    legiveis += 1;
    quantidade += disponiveis;
    if (disponiveis > 0 && (custo === null || centavos < custo)) custo = centavos;
  }
  if (pares.length > 0 && legiveis === 0) return null;
  return { custo, quantidade };
}

/** Objeto JSON; a lista vazia do PHP (`[]`) vale como objeto vazio. `null` = outro formato. */
function objetoOuVazio(valor: unknown): Record<string, unknown> | null {
  if (Array.isArray(valor)) return valor.length === 0 ? {} : null;
  const lido = z.record(z.string(), z.unknown()).safeParse(valor);
  return lido.success ? lido.data : null;
}

/**
 * Forma do valor sem os valores (tipos e até 4 chaves), para o log dizer que formato chegou.
 * Sem `:` porque o registro corta o detalhe nesse caractere.
 */
function descreverFormato(valor: unknown): string {
  if (valor === undefined) return 'nao-json';
  if (valor === null) return 'nulo';
  if (Array.isArray(valor)) return `lista(${String(valor.length)})`;
  if (typeof valor === 'object') {
    const chaves = Object.keys(valor);
    const amostra = chaves.slice(0, 4).map((chave) => chave.replaceAll(':', '').slice(0, 10));
    return `objeto(${amostra.join(',')}${chaves.length > 4 ? ',...' : ''})`;
  }
  return typeof valor;
}
