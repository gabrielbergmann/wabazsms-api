import type { CodigoErroAtivacao } from './tradutor-erro-meta';
import { esperaAntesDaTentativa, MENSAGENS_ATIVACAO } from './tradutor-erro-meta';
import type { NomeExibicao } from './nome-exibicao';

/** Folga para o job atrasado da repetição, que pode rodar milissegundos antes do relógio. */
const TOLERANCIA_REPETICAO_MS = 1000;

export const ETAPAS_ATIVACAO_WABA = [
  'AGUARDANDO_NUMERO',
  'NUMERO_ADICIONADO',
  'CODIGO_SOLICITADO',
  'CODIGO_RECEBIDO',
  'CODIGO_CONFIRMADO',
  'REGISTRADO',
] as const;
export type EtapaAtivacaoWaba = (typeof ETAPAS_ATIVACAO_WABA)[number];

export const STATUS_ATIVACAO_WABA = ['EM_ANDAMENTO', 'CONCLUIDA', 'FALHOU'] as const;
export type StatusAtivacaoWaba = (typeof STATUS_ATIVACAO_WABA)[number];

export interface PropsAtivacaoWaba {
  id: string;
  organizacaoId: string;
  pedidoId: string;
  wabaId: string | null;
  metaWabaId: string;
  nomeExibicao: string;
  numeroTelefone: string | null;
  metaNumeroId: string | null;
  etapa: EtapaAtivacaoWaba;
  status: StatusAtivacaoWaba;
  etapaEmExecucao: boolean;
  pinCifrado: string | null;
  erroCodigo: string | null;
  erroMensagem: string | null;
  erroMetaCodigo: number | null;
  tentativasEtapa: number;
  numeroAdicionadoEm: Date | null;
  codigoSolicitadoEm: Date | null;
  codigoRecebidoEm: Date | null;
  codigoConfirmadoEm: Date | null;
  registradoEm: Date | null;
  falhouEm: Date | null;
  criadoPorUsuarioId: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** O que a ativação precisa saber do pedido (lido pela `PedidosConsultaPorta`). */
export interface PedidoDaAtivacao {
  status:
    'CRIADO' | 'AGUARDANDO_CODIGO' | 'CODIGO_RECEBIDO' | 'CONCLUIDO' | 'CANCELADO' | 'EXPIRADO';
  numeroTelefone: string | null;
  codigoRecebido: string | null;
  codigoRecebidoEm: Date | null;
}

/** Próximo passo da ativação, decidido só pelo estado gravado e pelo pedido (idempotente). */
export type AcaoAtivacao =
  | { tipo: 'NENHUMA' }
  | { tipo: 'AGUARDAR' }
  | { tipo: 'FALHAR'; codigo: CodigoErroAtivacao }
  | { tipo: 'REINICIAR' }
  | { tipo: 'RECEBER_CODIGO' }
  | { tipo: 'ADICIONAR_NUMERO'; numeroTelefone: string }
  | { tipo: 'PEDIR_CODIGO' }
  | { tipo: 'CONFIRMAR_CODIGO'; digitos: string }
  | { tipo: 'REGISTRAR_NUMERO' };

const ORDEM: Readonly<Record<EtapaAtivacaoWaba, number>> = {
  AGUARDANDO_NUMERO: 0,
  NUMERO_ADICIONADO: 1,
  CODIGO_SOLICITADO: 2,
  CODIGO_RECEBIDO: 3,
  CODIGO_CONFIRMADO: 4,
  REGISTRADO: 5,
};

const PEDIDO_FINALIZADO = new Set<PedidoDaAtivacao['status']>([
  'CONCLUIDO',
  'CANCELADO',
  'EXPIRADO',
]);

/** Só os dígitos do código (`123-830` → `123830`), como o `verify_code` exige. */
export function digitosDoCodigo(codigo: string): string {
  return codigo.replace(/\D/g, '');
}

/**
 * Ativação do número do pedido na WABA (spec 007, ADR-004). Máquina de estados:
 * `AGUARDANDO_NUMERO → NUMERO_ADICIONADO → CODIGO_SOLICITADO → CODIGO_RECEBIDO →
 * CODIGO_CONFIRMADO → REGISTRADO`; número novo antes do código volta ao início (RF18);
 * erro permanente, prazo ou pedido sem código levam a `FALHOU`.
 */
export class AtivacaoWaba {
  private constructor(private props: PropsAtivacaoWaba) {}

  static criar(dados: {
    id: string;
    organizacaoId: string;
    pedidoId: string;
    wabaId: string;
    metaWabaId: string;
    nomeExibicao: NomeExibicao;
    usuarioId: string;
    agora: Date;
  }): AtivacaoWaba {
    return new AtivacaoWaba({
      id: dados.id,
      organizacaoId: dados.organizacaoId,
      pedidoId: dados.pedidoId,
      wabaId: dados.wabaId,
      metaWabaId: dados.metaWabaId,
      nomeExibicao: dados.nomeExibicao.valor,
      numeroTelefone: null,
      metaNumeroId: null,
      etapa: 'AGUARDANDO_NUMERO',
      status: 'EM_ANDAMENTO',
      etapaEmExecucao: false,
      pinCifrado: null,
      erroCodigo: null,
      erroMensagem: null,
      erroMetaCodigo: null,
      tentativasEtapa: 0,
      numeroAdicionadoEm: null,
      codigoSolicitadoEm: null,
      codigoRecebidoEm: null,
      codigoConfirmadoEm: null,
      registradoEm: null,
      falhouEm: null,
      criadoPorUsuarioId: dados.usuarioId,
      criadoEm: dados.agora,
      atualizadoEm: dados.agora,
    });
  }

  static reconstituir(props: PropsAtivacaoWaba): AtivacaoWaba {
    return new AtivacaoWaba({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get status(): StatusAtivacaoWaba {
    return this.props.status;
  }

  get etapa(): EtapaAtivacaoWaba {
    return this.props.etapa;
  }

  paraProps(): PropsAtivacaoWaba {
    return { ...this.props };
  }

  /** Etapa marcada como em execução há mais que `limiteMs`: o processo caiu no meio. */
  execucaoAbandonada(agora: Date, limiteMs: number): boolean {
    return (
      this.props.etapaEmExecucao && agora.getTime() - this.props.atualizadoEm.getTime() > limiteMs
    );
  }

  decidir(pedido: PedidoDaAtivacao, agora: Date, prazoMaximoMs: number): AcaoAtivacao {
    const p = this.props;
    if (p.status !== 'EM_ANDAMENTO') return { tipo: 'NENHUMA' };
    if (agora.getTime() - p.criadoEm.getTime() > prazoMaximoMs) {
      return { tipo: 'FALHAR', codigo: 'META_ATIVACAO_PRAZO_ESGOTADO' };
    }
    switch (p.etapa) {
      case 'CODIGO_RECEBIDO': {
        if (pedido.codigoRecebido === null) return { tipo: 'AGUARDAR' };
        const digitos = digitosDoCodigo(pedido.codigoRecebido);
        return digitos === ''
          ? { tipo: 'FALHAR', codigo: 'META_CODIGO_RECUSADO' }
          : { tipo: 'CONFIRMAR_CODIGO', digitos };
      }
      case 'CODIGO_CONFIRMADO':
        return { tipo: 'REGISTRAR_NUMERO' };
      case 'REGISTRADO':
        return { tipo: 'NENHUMA' };
      default:
        return this.decidirAntesDoCodigo(pedido);
    }
  }

  private decidirAntesDoCodigo(pedido: PedidoDaAtivacao): AcaoAtivacao {
    const p = this.props;
    // Só vale o código que chegou depois do pedido de código à Meta.
    if (
      p.etapa === 'CODIGO_SOLICITADO' &&
      p.codigoSolicitadoEm !== null &&
      pedido.codigoRecebido !== null &&
      pedido.codigoRecebidoEm !== null &&
      pedido.codigoRecebidoEm.getTime() >= p.codigoSolicitadoEm.getTime()
    ) {
      return { tipo: 'RECEBER_CODIGO' };
    }
    if (PEDIDO_FINALIZADO.has(pedido.status)) {
      return { tipo: 'FALHAR', codigo: 'META_ATIVACAO_PEDIDO_SEM_CODIGO' };
    }
    if (pedido.numeroTelefone === null) return { tipo: 'AGUARDAR' };
    if (p.etapa !== 'AGUARDANDO_NUMERO' && p.numeroTelefone !== pedido.numeroTelefone) {
      return { tipo: 'REINICIAR' };
    }
    if (p.etapa === 'AGUARDANDO_NUMERO') {
      return { tipo: 'ADICIONAR_NUMERO', numeroTelefone: pedido.numeroTelefone };
    }
    if (p.etapa === 'NUMERO_ADICIONADO') return { tipo: 'PEDIR_CODIGO' };
    return { tipo: 'AGUARDAR' };
  }

  /** Grava "etapa em execução" antes de chamar a Meta fora da transação. */
  iniciarExecucao(agora: Date): void {
    this.exigirEmAndamento();
    this.props.etapaEmExecucao = true;
    this.props.atualizadoEm = agora;
  }

  /** Número novo no pedido antes do código (RF18): refaz adicionar e pedir código. */
  reiniciar(agora: Date): void {
    this.exigirAntesDe('CODIGO_RECEBIDO');
    Object.assign(this.props, {
      etapa: 'AGUARDANDO_NUMERO',
      numeroTelefone: null,
      metaNumeroId: null,
      numeroAdicionadoEm: null,
      codigoSolicitadoEm: null,
      tentativasEtapa: 0,
      etapaEmExecucao: false,
      atualizadoEm: agora,
    });
  }

  numeroAdicionado(numeroTelefone: string, metaNumeroId: string, agora: Date): void {
    this.exigirEtapa('AGUARDANDO_NUMERO');
    this.avancar('NUMERO_ADICIONADO', agora);
    this.props.numeroTelefone = numeroTelefone;
    this.props.metaNumeroId = metaNumeroId;
    this.props.numeroAdicionadoEm = agora;
  }

  /**
   * `solicitadoEm` é o início da chamada `request_code`, não a volta dela: o SMS pode chegar
   * ao pedido antes de a resposta da Meta voltar, e o código precisa ser aceito.
   */
  codigoSolicitado(agora: Date, solicitadoEm: Date = agora): void {
    this.exigirEtapa('NUMERO_ADICIONADO');
    this.avancar('CODIGO_SOLICITADO', agora);
    this.props.codigoSolicitadoEm = solicitadoEm;
  }

  codigoRecebido(agora: Date): void {
    this.exigirEtapa('CODIGO_SOLICITADO');
    this.avancar('CODIGO_RECEBIDO', agora);
    this.props.codigoRecebidoEm = agora;
  }

  /** Confirmado pela Meta, ou já verificado antes (`136024`: pula do pedido de código). */
  codigoConfirmado(agora: Date): void {
    if (this.props.etapa !== 'CODIGO_RECEBIDO' && this.props.etapa !== 'NUMERO_ADICIONADO') {
      throw new Error(`transicao invalida de ${this.props.etapa} para CODIGO_CONFIRMADO`);
    }
    this.exigirEmAndamento();
    this.avancar('CODIGO_CONFIRMADO', agora);
    this.props.codigoConfirmadoEm = agora;
  }

  /** PIN cifrado gravado antes do `register` para que a repetição use o mesmo (ADR-006). */
  definirPin(pinCifrado: string): void {
    this.exigirEtapa('CODIGO_CONFIRMADO');
    this.props.pinCifrado ??= pinCifrado;
  }

  get pinCifrado(): string | null {
    return this.props.pinCifrado;
  }

  registrado(agora: Date): void {
    this.exigirEtapa('CODIGO_CONFIRMADO');
    if (this.props.pinCifrado === null) throw new Error('registro sem PIN gravado');
    this.avancar('REGISTRADO', agora);
    this.props.status = 'CONCLUIDA';
    this.props.registradoEm = agora;
  }

  /** `motivoMeta`: explicação da Meta, já sem segredos, somada à mensagem simples (ADR-023). */
  falhar(
    codigo: CodigoErroAtivacao,
    codigoMeta: number | null,
    agora: Date,
    motivoMeta: string | null = null,
  ): void {
    this.exigirEmAndamento();
    const mensagem = MENSAGENS_ATIVACAO[codigo];
    Object.assign(this.props, {
      status: 'FALHOU',
      etapaEmExecucao: false,
      erroCodigo: codigo,
      erroMensagem:
        motivoMeta === null ? mensagem : `${mensagem} Motivo informado pela Meta: ${motivoMeta}`,
      erroMetaCodigo: codigoMeta,
      falhouEm: agora,
      atualizadoEm: agora,
    });
  }

  /** Erro transitório: conta a tentativa e libera a etapa para o próximo job. */
  /**
   * Repetição de chamada que falhou de forma transitória ainda não venceu a espera crescente
   * (RF21): quem chegar antes (varredura, evento) não chama a Meta.
   */
  aguardandoRepeticao(agora: Date): boolean {
    const { tentativasEtapa, atualizadoEm } = this.props;
    if (tentativasEtapa === 0) return false;
    const liberadaEm = atualizadoEm.getTime() + esperaAntesDaTentativa(tentativasEtapa);
    return agora.getTime() + TOLERANCIA_REPETICAO_MS < liberadaEm;
  }

  registrarTentativaFalha(agora: Date): number {
    this.exigirEmAndamento();
    this.props.tentativasEtapa += 1;
    this.props.etapaEmExecucao = false;
    this.props.atualizadoEm = agora;
    return this.props.tentativasEtapa;
  }

  /** BM exige reautorização (RF12): fica parada na etapa em que está. */
  pausar(agora: Date): void {
    this.exigirEmAndamento();
    this.props.etapaEmExecucao = false;
    this.props.atualizadoEm = agora;
  }

  private avancar(etapa: EtapaAtivacaoWaba, agora: Date): void {
    this.props.etapa = etapa;
    this.props.tentativasEtapa = 0;
    this.props.etapaEmExecucao = false;
    this.props.atualizadoEm = agora;
  }

  private exigirEmAndamento(): void {
    if (this.props.status !== 'EM_ANDAMENTO') {
      throw new Error(`ativacao ${this.props.status} nao muda mais`);
    }
  }

  private exigirEtapa(etapa: EtapaAtivacaoWaba): void {
    this.exigirEmAndamento();
    if (this.props.etapa !== etapa) {
      throw new Error(`transicao invalida: etapa ${this.props.etapa}, esperada ${etapa}`);
    }
  }

  private exigirAntesDe(etapa: EtapaAtivacaoWaba): void {
    this.exigirEmAndamento();
    if (ORDEM[this.props.etapa] >= ORDEM[etapa]) {
      throw new Error(`transicao invalida: etapa ${this.props.etapa} ja passou de ${etapa}`);
    }
  }
}
