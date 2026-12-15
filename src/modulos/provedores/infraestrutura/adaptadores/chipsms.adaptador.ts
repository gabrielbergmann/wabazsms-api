import { z } from 'zod';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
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
import type { ConfiguracaoChipSms } from '../configuracao/configuracao-provedores';
import {
  categoriaPorStatus,
  type ClienteHttpProvedor,
  lerJson,
} from '../http/cliente-http-provedor';
import type { TemposChamada } from './tempos-chamada';

const envelope = z.object({
  error: z.boolean(),
  message: z.string().optional(),
  data: z.unknown().optional(),
});
const decimal = z.union([z.number(), z.string()]);
// Doc: `{"73": 4.5}`, o preço por id de país. Número e lista continuam aceitos.
const precos = z.union([decimal, z.array(decimal), z.record(z.string(), decimal.nullable())]);
const servidor = z.object({ prices: precos.nullish(), premiumPrices: precos.nullish() });
const servico = z.object({ code: z.string(), servidores: z.array(servidor).default([]) });
const listaServicos = z.union([
  z.array(servico),
  z.object({ data: z.array(servico) }).transform((corpo) => corpo.data),
]);
const compraCriada = z.object({
  compraId: z.union([z.string(), z.number()]),
  numero: z.union([z.string(), z.number()]),
  valor: decimal.optional(),
});
const compraLida = z.object({ status: z.string(), codigo: z.string().nullish() });
const saldo = z.object({ saldo: decimal });

/**
 * ChipSMS (REST com `Bearer`, respostas `{ error, message, data }`). Compra com
 * `Idempotency-Key` = id da tentativa, repetida uma vez com a mesma chave se o tempo esgotar
 * (RF14). Sem novo SMS e sem chamada de conclusão (guia).
 */
export class ChipSmsAdaptador implements ProvedorNumerosPorta {
  readonly codigo = 'CHIPSMS' as const;

  constructor(
    private readonly configuracao: ConfiguracaoChipSms,
    private readonly token: string,
    private readonly caps: CapacidadesProvedor,
    private readonly http: ClienteHttpProvedor,
    private readonly tempos: TemposChamada,
  ) {}

  capacidades(): CapacidadesProvedor {
    return this.caps;
  }

  async consultarOferta(): Promise<OfertaConsultada> {
    const dados = await this.chamar('oferta', 'GET', '/servicos', {
      consulta: { tipo: 'chip', country: String(this.configuracao.pais) },
    });
    const lista = listaServicos.safeParse(dados);
    if (!lista.success) throw this.http.falha('oferta', 'RESPOSTA_DESCONHECIDA', 'servicos');
    const servicoWa = lista.data.find((item) => item.code === this.configuracao.servico);
    if (servicoWa === undefined) {
      return {
        disponivel: false,
        quantidade: 0,
        custo: Dinheiro.zero(),
        custoPremium: null,
        taxaDeclarada: null,
      };
    }
    const pais = String(this.configuracao.pais);
    const custo = menorPreco(
      servicoWa.servidores.map((item) => item.prices),
      pais,
    );
    const custoPremium = menorPreco(
      servicoWa.servidores.map((item) => item.premiumPrices),
      pais,
    );
    return {
      disponivel: custo !== null,
      // A ChipSMS não informa quantidade por serviço (guia).
      quantidade: null,
      custo: Dinheiro.deCentavos(custo ?? 0n),
      custoPremium: custoPremium === null ? null : Dinheiro.deCentavos(custoPremium),
      taxaDeclarada: null,
    };
  }

  async comprarNumero(compra: CompraNumero): Promise<NumeroComprado> {
    const opcoes = {
      corpo: {
        tipo: 'chip',
        servico: this.configuracao.servico,
        pais: String(this.configuracao.pais),
        chipPremium: compra.premium,
      },
      cabecalhos: { 'idempotency-key': compra.idTentativa },
      timeoutMs: this.tempos.compraTimeoutMs,
    };
    let dados: unknown;
    try {
      dados = await this.chamar('compra', 'POST', '/compras', opcoes);
    } catch (erro) {
      // Mesma chave: a ChipSMS devolve a compra já feita sem cobrar de novo (ADR-003).
      if (!(erro instanceof ErroProvedor) || !erro.tempoEsgotado) throw erro;
      dados = await this.chamar('compra', 'POST', '/compras', opcoes);
    }
    const lida = compraCriada.safeParse(dados);
    const telefone = lida.success ? normalizarTelefoneBrasil(String(lida.data.numero)) : null;
    if (!lida.success || telefone === null) {
      throw this.http.falha('compra', 'RESPOSTA_DESCONHECIDA', 'compras');
    }
    const valor =
      lida.data.valor === undefined ? null : decimalParaCentavos(lida.data.valor, 'cima');
    return {
      referenciaExterna: String(lida.data.compraId),
      numeroTelefone: telefone,
      operadora: null,
      custo: valor === null ? null : Dinheiro.deCentavos(valor),
    };
  }

  async consultarEstado(referenciaExterna: string): Promise<EstadoConsultado> {
    const dados = await this.chamar(
      'estado',
      'GET',
      `/compras/${encodeURIComponent(referenciaExterna)}`,
    );
    const lida = compraLida.safeParse(dados);
    if (!lida.success) throw this.http.falha('estado', 'RESPOSTA_DESCONHECIDA', 'compra');
    const codigo = lida.data.codigo?.trim() ?? '';
    const status = normalizar(lida.data.status);
    if (status === 'aguardando codigo') return { tipo: 'AGUARDANDO_CODIGO' };
    if (['codigo recebido', 'concluido', 'cancelado', 'banido'].includes(status)) {
      // Com código, o código vale mesmo se a compra foi encerrada depois (ADR-012 do produto).
      if (codigo !== '') return { tipo: 'CODIGO_RECEBIDO', codigo, textoSms: null };
      if (status !== 'codigo recebido') return { tipo: 'ENCERRADA_PELO_PROVEDOR' };
    }
    throw this.http.falha('estado', 'RESPOSTA_DESCONHECIDA', `status ${status}`);
  }

  pedirNovoSms(): Promise<void> {
    return Promise.reject(this.http.falha('novo_sms', 'RESPOSTA_DESCONHECIDA', 'nao suportado'));
  }

  /** Sem endpoint de conclusão na ChipSMS (guia): operação local. */
  concluir(): Promise<void> {
    return Promise.resolve();
  }

  async cancelar(referenciaExterna: string): Promise<ResultadoCancelamentoProvedor> {
    try {
      await this.chamar(
        'cancelar',
        'POST',
        `/compras/${encodeURIComponent(referenciaExterna)}/cancelar`,
      );
      return 'CANCELADA';
    } catch (erro) {
      if (!(erro instanceof RecusaChipSms)) throw erro;
      const mensagem = erro.mensagem;
      if (/codigo|sms/.test(mensagem)) return 'CODIGO_JA_RECEBIDO';
      // Limite diário de cancelamentos (doc): repetir até o fim da janela não adianta.
      if (mensagem.includes('limite') && /\bdia\b|diari|hoje/.test(mensagem)) {
        return 'NAO_CANCELAVEL';
      }
      if (/minuto|aguarde|tempo|limite/.test(mensagem)) return 'AINDA_NAO_PERMITIDO';
      if (mensagem.includes('cancelad')) return 'CANCELADA';
      throw erro.erroProvedor;
    }
  }

  async consultarSaldo(): Promise<Dinheiro> {
    const lido = saldo.safeParse(await this.chamar('saldo', 'GET', '/saldo'));
    const centavos = lido.success ? decimalParaCentavos(lido.data.saldo, 'baixo') : null;
    if (centavos === null) throw this.http.falha('saldo', 'RESPOSTA_DESCONHECIDA', 'saldo');
    return Dinheiro.deCentavos(centavos);
  }

  private async chamar(
    operacao: string,
    metodo: 'GET' | 'POST',
    caminho: string,
    opcoes: {
      consulta?: Record<string, string>;
      corpo?: unknown;
      cabecalhos?: Record<string, string>;
      timeoutMs?: number;
    } = {},
  ): Promise<unknown> {
    const url = new URL(`${this.configuracao.urlBase.replace(/\/$/, '')}${caminho}`);
    for (const [nome, valor] of Object.entries(opcoes.consulta ?? {}))
      url.searchParams.set(nome, valor);
    const resposta = await this.http.requisitar({
      operacao,
      metodo,
      url,
      cabecalhos: { authorization: `Bearer ${this.token}`, ...opcoes.cabecalhos },
      ...(opcoes.corpo === undefined ? {} : { corpoJson: opcoes.corpo }),
      timeoutMs: opcoes.timeoutMs ?? this.tempos.timeoutMs,
    });
    const categoria = categoriaPorStatus(resposta.status);
    if (categoria !== null)
      throw this.http.falha(operacao, categoria, `HTTP ${String(resposta.status)}`);
    const lido = envelope.safeParse(lerJson(resposta.texto));
    if (!lido.success)
      throw this.http.falha(operacao, 'RESPOSTA_DESCONHECIDA', `HTTP ${String(resposta.status)}`);
    if (lido.data.error) {
      const mensagem = normalizar(lido.data.message ?? '');
      throw new RecusaChipSms(
        mensagem,
        this.http.falha(operacao, categoriaDaMensagem(mensagem), 'recusa'),
      );
    }
    return lido.data.data;
  }
}

/** Recusa de regra (`error: true`) com a mensagem normalizada, para o cancelamento decidir. */
class RecusaChipSms extends ErroProvedor {
  constructor(
    readonly mensagem: string,
    readonly erroProvedor: ErroProvedor,
  ) {
    super({
      provedor: erroProvedor.provedor,
      operacao: erroProvedor.operacao,
      categoria: erroProvedor.categoria,
      detalhe: erroProvedor.detalhe,
    });
  }
}

/** A ChipSMS só documenta a mensagem "Saldo insuficiente"; o resto é deduzido com cuidado. */
function categoriaDaMensagem(mensagem: string): CategoriaErroProvedor {
  if (mensagem.includes('saldo')) return 'SEM_SALDO';
  if (/indisponivel|sem numero|estoque|esgotad/.test(mensagem)) return 'SEM_NUMERO';
  if (/token|autoriz|bloquead/.test(mensagem)) return 'CREDENCIAL_INVALIDA';
  return 'RESPOSTA_DESCONHECIDA';
}

/** Minúsculas e sem acento (os status da ChipSMS vêm em português com acento). */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Menor preço entre os servidores para o país. `prices` vem como objeto por id de país (doc);
 * número, texto ou lista também são aceitos.
 */
function menorPreco(
  valores: readonly (z.output<typeof precos> | null | undefined)[],
  pais: string,
): bigint | null {
  let menor: bigint | null = null;
  for (const valor of valores) {
    const lista = precosDoPais(valor, pais);
    for (const item of lista) {
      const centavos = decimalParaCentavos(item, 'cima');
      if (centavos !== null && centavos > 0n && (menor === null || centavos < menor))
        menor = centavos;
    }
  }
  return menor;
}

function precosDoPais(
  valor: z.output<typeof precos> | null | undefined,
  pais: string,
): readonly (string | number)[] {
  if (valor === null || valor === undefined) return [];
  if (Array.isArray(valor)) return valor;
  if (typeof valor === 'object') {
    const doPais = valor[pais];
    return doPais === null || doPais === undefined ? [] : [doPais];
  }
  return [valor];
}
