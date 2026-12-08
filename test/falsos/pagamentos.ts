import { Dinheiro } from '../../src/compartilhado/dominio/dinheiro';
import type {
  AvisosRecargaPorta,
  RecargaConfirmadaAviso,
} from '../../src/modulos/pagamentos/aplicacao/portas/avisos-recarga.porta';
import type { CarteiraPorta } from '../../src/modulos/pagamentos/aplicacao/portas/carteira.porta';
import type { FilaConciliacaoPorta } from '../../src/modulos/pagamentos/aplicacao/portas/fila-conciliacao.porta';
import type {
  CobrancaConsultada,
  CobrancaCriada,
  GatewayPixPorta,
  NovaCobranca,
} from '../../src/modulos/pagamentos/aplicacao/portas/gateway-pix.porta';
import type { PixSimuladoPorta } from '../../src/modulos/pagamentos/aplicacao/portas/pix-simulado.porta';
import type {
  FiltroRecargas,
  RecargaRepositorio,
  ResumoRecargas,
} from '../../src/modulos/pagamentos/aplicacao/portas/recarga.repositorio';
import type { UsuariosPagamentosPorta } from '../../src/modulos/pagamentos/aplicacao/portas/usuarios.porta';
import type { ValidadorAssinaturaMercadoPagoPorta } from '../../src/modulos/pagamentos/aplicacao/portas/validador-assinatura.porta';
import { type AdaptadorPix, Recarga } from '../../src/modulos/pagamentos/dominio/recarga.entidade';

/** Recargas em memória; cada leitura devolve uma cópia (como o banco). */
export class RecargasMemoria implements RecargaRepositorio {
  readonly linhas = new Map<string, Recarga>();
  bloqueios: string[] = [];

  inserir(recarga: Recarga): Promise<void> {
    this.linhas.set(recarga.id, copia(recarga));
    return Promise.resolve();
  }

  salvar(recarga: Recarga): Promise<void> {
    this.linhas.set(recarga.id, copia(recarga));
    return Promise.resolve();
  }

  buscarPorId(id: string): Promise<Recarga | null> {
    const recarga = this.linhas.get(id);
    return Promise.resolve(recarga === undefined ? null : copia(recarga));
  }

  bloquearPorId(id: string): Promise<Recarga | null> {
    this.bloqueios.push(id);
    return this.buscarPorId(id);
  }

  buscarPorReferencia(adaptador: AdaptadorPix, referenciaGateway: string): Promise<Recarga | null> {
    const recarga = [...this.linhas.values()].find(
      (candidata) =>
        candidata.adaptador === adaptador && candidata.referenciaGateway === referenciaGateway,
    );
    return Promise.resolve(recarga === undefined ? null : copia(recarga));
  }

  listar(filtro: FiltroRecargas): Promise<{ itens: Recarga[]; total: number }> {
    const filtradas = [...this.linhas.values()]
      .filter(
        (recarga) =>
          (filtro.organizacaoId === null || recarga.organizacaoId === filtro.organizacaoId) &&
          (filtro.status === undefined || recarga.status === filtro.status) &&
          (filtro.inicio === undefined || recarga.paraProps().criadoEm >= filtro.inicio) &&
          (filtro.fim === undefined || recarga.paraProps().criadoEm < filtro.fim),
      )
      .reverse();
    const inicio = (filtro.pagina - 1) * filtro.tamanho;
    return Promise.resolve({
      itens: filtradas.slice(inicio, inicio + filtro.tamanho).map(copia),
      total: filtradas.length,
    });
  }

  resumirConfirmadas(inicio: Date, fim: Date): Promise<ResumoRecargas> {
    const confirmadas = [...this.linhas.values()]
      .map((recarga) => recarga.paraProps())
      .filter(
        (props) =>
          props.status === 'CONFIRMADA' &&
          props.confirmadaEm !== null &&
          props.confirmadaEm >= inicio &&
          props.confirmadaEm < fim,
      );
    return Promise.resolve({
      quantidade: confirmadas.length,
      valorCentavos: confirmadas.reduce((soma, props) => soma + props.valor.centavos, 0n),
    });
  }

  pendentesMaisAntigas(limite: number): Promise<Recarga[]> {
    return Promise.resolve(
      [...this.linhas.values()]
        .filter((recarga) => recarga.status === 'PENDENTE')
        .slice(0, limite)
        .map(copia),
    );
  }

  obter(id: string): Recarga {
    const recarga = this.linhas.get(id);
    if (recarga === undefined) throw new Error(`recarga inexistente: ${id}`);
    return recarga;
  }
}

function copia(recarga: Recarga): Recarga {
  return Recarga.reconstituir({ ...recarga.paraProps() });
}

/** Gateway Pix programável: respostas por referência e erros a lançar. */
export class GatewayPixFalso implements GatewayPixPorta {
  readonly criadas: NovaCobranca[] = [];
  readonly consultadas: string[] = [];
  respostaCriacao: (cobranca: NovaCobranca) => CobrancaCriada = (cobranca) => ({
    referenciaGateway: `ORD-${cobranca.recargaId}`,
    pagamentoGatewayId: `PAY-${cobranca.recargaId}`,
    copiaECola: '00020126PIX',
    qrCodeBase64: 'iVBORw0KGgo',
    linkPagamento: 'https://pagamento.exemplo.dev/pix',
    expiraEm: new Date('2026-12-03T12:30:00.000Z'),
    situacao: 'AGUARDANDO',
    situacaoGateway: 'action_required/waiting_transfer',
  });
  erroCriacao: Error | null = null;
  consultas = new Map<string, CobrancaConsultada>();
  erroConsulta: Error | null = null;

  criarCobranca(cobranca: NovaCobranca): Promise<CobrancaCriada> {
    this.criadas.push(cobranca);
    if (this.erroCriacao !== null) return Promise.reject(this.erroCriacao);
    return Promise.resolve(this.respostaCriacao(cobranca));
  }

  consultarCobranca(referenciaGateway: string): Promise<CobrancaConsultada> {
    this.consultadas.push(referenciaGateway);
    if (this.erroConsulta !== null) return Promise.reject(this.erroConsulta);
    const consulta = this.consultas.get(referenciaGateway);
    if (consulta === undefined) return Promise.reject(new Error('order inexistente no falso'));
    return Promise.resolve(consulta);
  }
}

/** Carteira falsa: crédito idempotente por recarga e aceite dos Termos por usuário. */
export class CarteiraPortaFalsa implements CarteiraPorta {
  readonly creditos = new Map<string, bigint>();
  saldo = 0n;
  readonly aceitos = new Set<string>();

  creditarRecarga(entrada: {
    organizacaoId: string;
    recargaId: string;
    valor: Dinheiro;
  }): Promise<{ saldoDisponivel: Dinheiro }> {
    if (!this.creditos.has(entrada.recargaId)) {
      this.creditos.set(entrada.recargaId, entrada.valor.centavos);
      this.saldo += entrada.valor.centavos;
    }
    return Promise.resolve({ saldoDisponivel: Dinheiro.deCentavos(this.saldo) });
  }

  termosAceitos(usuarioId: string): Promise<boolean> {
    return Promise.resolve(this.aceitos.has(usuarioId));
  }
}

export class FilaConciliacaoFalsa implements FilaConciliacaoPorta {
  readonly conciliacoes: { referenciaGateway: string; origem: string }[] = [];
  readonly recuperacoes: { recargaId: string; atrasoMs: number }[] = [];

  conciliar(referenciaGateway: string, origem: string): Promise<void> {
    this.conciliacoes.push({ referenciaGateway, origem });
    return Promise.resolve();
  }

  recuperarCobranca(recargaId: string, atrasoMs: number): Promise<void> {
    this.recuperacoes.push({ recargaId, atrasoMs });
    return Promise.resolve();
  }
}

/** Confere se a assinatura recebida é `assinado(<manifesto>)` em hexadecimal. */
export class ValidadorAssinaturaFalso implements ValidadorAssinaturaMercadoPagoPorta {
  readonly manifestos: string[] = [];

  confere(manifesto: string, assinaturaHex: string): boolean {
    this.manifestos.push(manifesto);
    return assinaturaHex === assinaturaFalsa(manifesto);
  }
}

export function assinaturaFalsa(manifesto: string): string {
  return Buffer.from(`assinado(${manifesto})`).toString('hex');
}

export class PixSimuladoFalso implements PixSimuladoPorta {
  readonly pagos = new Map<string, bigint>();
  existe = true;

  pagar(referenciaGateway: string, valorPago: Dinheiro): Promise<boolean> {
    if (!this.existe) return Promise.resolve(false);
    this.pagos.set(referenciaGateway, valorPago.centavos);
    return Promise.resolve(true);
  }
}

export class AvisosRecargaFalsos implements AvisosRecargaPorta {
  readonly confirmadas: RecargaConfirmadaAviso[] = [];
  readonly emAnalise: { recargaId: string; organizacaoId: string }[] = [];

  recargaConfirmada(aviso: RecargaConfirmadaAviso): Promise<void> {
    this.confirmadas.push(aviso);
    return Promise.resolve();
  }

  recargaEmAnalise(aviso: { recargaId: string; organizacaoId: string }): Promise<void> {
    this.emAnalise.push(aviso);
    return Promise.resolve();
  }
}

export class UsuariosPagamentosFalsos implements UsuariosPagamentosPorta {
  emailDe(usuarioId: string): Promise<string> {
    return Promise.resolve(`${usuarioId}@exemplo.dev`);
  }
}

/** Logger em memória do adaptador do Mercado Pago (confere que nada sensível vai ao log). */
export class RegistroMercadoPagoMemoria {
  readonly linhas: {
    nivel: 'info' | 'warn' | 'error';
    dados: Record<string, unknown>;
    mensagem: string;
  }[] = [];

  info(dados: Record<string, unknown>, mensagem: string): void {
    this.linhas.push({ nivel: 'info', dados, mensagem });
  }

  warn(dados: Record<string, unknown>, mensagem: string): void {
    this.linhas.push({ nivel: 'warn', dados, mensagem });
  }

  error(dados: Record<string, unknown>, mensagem: string): void {
    this.linhas.push({ nivel: 'error', dados, mensagem });
  }

  texto(): string {
    return JSON.stringify(this.linhas);
  }
}

/** Order no formato da Orders API (montada a partir do guia), para o servidor falso. */
export function orderFalsa(mudancas: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3',
    type: 'online',
    status: 'action_required',
    status_detail: 'waiting_transfer',
    external_reference: '0193a3f2-d000-7000-8000-000000000020',
    total_amount: '50.00',
    integration_data: { application_id: '1234567890' },
    transactions: {
      payments: [
        {
          id: 'PAY01JQ4S4KY8HWQ6NA5PXB65B3D3',
          amount: '50.00',
          status: 'action_required',
          date_of_expiration: '2026-12-03T12:30:00.000-03:00',
          payment_method: {
            id: 'pix',
            type: 'bank_transfer',
            qr_code: '00020126580014br.gov.bcb.pix-segredo',
            qr_code_base64: 'iVBORw0KGgo-segredo',
            ticket_url: 'https://www.mercadopago.com.br/payments/123/ticket',
          },
        },
      ],
    },
    ...mudancas,
  };
}
