import type { Dinheiro, Moeda } from '../../../compartilhado/dominio/dinheiro';
import { CATALOGO_PROVEDORES, type CodigoProvedor } from './codigo-provedor';
import type { CategoriaErroProvedor } from './erro-provedor';
import { ProvedoresErros } from './provedores.erros';

export type MotivoRetirada = 'FALHAS' | 'SEM_SALDO' | 'CREDENCIAL_INVALIDA';

export interface SaldoProvedor {
  centavos: bigint;
  moeda: Moeda;
  brlCentavos: bigint;
  lidoEm: Date;
}

export interface PropsProvedor {
  id: string;
  codigo: CodigoProvedor;
  nome: string;
  ativo: boolean;
  prioridade: number;
  credencialCifrada: string | null;
  segredoWebhookCifrado: string | null;
  tokenWebhookHash: string | null;
  configuracao: Record<string, unknown>;
  moeda: Moeda;
  retiradoAte: Date | null;
  motivoRetirada: MotivoRetirada | null;
  falhasSeguidas: number;
  saldo: SaldoProvedor | null;
  alertaSaldoEnviadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface RegrasRetirada {
  falhasParaRetirada: number;
  retiradaSegundos: number;
}

export interface Retirada {
  ate: Date;
  motivo: MotivoRetirada;
}

const RETIRADA_IMEDIATA: Partial<Record<CategoriaErroProvedor, MotivoRetirada>> = {
  SEM_SALDO: 'SEM_SALDO',
  CREDENCIAL_INVALIDA: 'CREDENCIAL_INVALIDA',
};

/** Fornecedor configurado na plataforma (linha de `provedores`). */
export class Provedor {
  private constructor(private props: PropsProvedor) {}

  /** Linha nova, inativa e sem credencial (ADR-010: nenhum provedor nasce ativo). */
  static criar(dados: {
    id: string;
    codigo: CodigoProvedor;
    configuracao: Record<string, unknown>;
    agora: Date;
  }): Provedor {
    const descricao = CATALOGO_PROVEDORES[dados.codigo];
    return new Provedor({
      id: dados.id,
      codigo: dados.codigo,
      nome: descricao.nome,
      ativo: false,
      prioridade: descricao.prioridadeInicial,
      credencialCifrada: null,
      segredoWebhookCifrado: null,
      tokenWebhookHash: null,
      configuracao: dados.configuracao,
      moeda: descricao.moeda,
      retiradoAte: null,
      motivoRetirada: null,
      falhasSeguidas: 0,
      saldo: null,
      alertaSaldoEnviadoEm: null,
      criadoEm: dados.agora,
      atualizadoEm: dados.agora,
    });
  }

  static reconstituir(props: PropsProvedor): Provedor {
    return new Provedor({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get codigo(): CodigoProvedor {
    return this.props.codigo;
  }

  get dados(): Readonly<PropsProvedor> {
    return this.props;
  }

  estaRetirado(agora: Date): boolean {
    return this.props.retiradoAte !== null && this.props.retiradoAte > agora;
  }

  /** Ativo e fora da retirada temporária: pode receber compras. */
  podeRotear(agora: Date): boolean {
    return this.props.ativo && !this.estaRetirado(agora);
  }

  configurar(
    mudancas: {
      credencialCifrada?: string;
      segredoWebhookCifrado?: string;
      configuracao?: Record<string, unknown>;
    },
    agora: Date,
  ): void {
    this.atualizar(agora, mudancas);
  }

  /**
   * Ativa (RF26). `SIMULADO` não ativa em produção (RF04); os demais exigem credencial e a
   * configuração mínima do protocolo (`configuracaoCompleta`).
   */
  ativar(dados: { producao: boolean; configuracaoCompleta: boolean }, agora: Date): void {
    if (this.props.codigo === 'SIMULADO') {
      if (dados.producao) throw ProvedoresErros.simuladoEmProducao();
    } else if (this.props.credencialCifrada === null) {
      throw ProvedoresErros.credencialAusente(this.props.codigo);
    } else if (!dados.configuracaoCompleta) {
      throw ProvedoresErros.configuracaoInvalida(['configuracao']);
    }
    this.atualizar(agora, { ativo: true });
  }

  desativar(agora: Date): void {
    this.atualizar(agora, { ativo: false });
  }

  definirPrioridade(prioridade: number, agora: Date): void {
    this.atualizar(agora, { prioridade });
  }

  definirTokenWebhookHash(hash: string, agora: Date): void {
    this.atualizar(agora, { tokenWebhookHash: hash });
  }

  /**
   * Conta uma falha (RF23, ADR-009). Sem saldo ou credencial inválida retira na hora; as
   * demais retiram ao atingir o limite de falhas seguidas. Devolve a retirada nova, se houve.
   */
  registrarFalha(
    categoria: CategoriaErroProvedor,
    regras: RegrasRetirada,
    agora: Date,
  ): Retirada | null {
    const falhasSeguidas = this.props.falhasSeguidas + 1;
    const motivo =
      RETIRADA_IMEDIATA[categoria] ??
      (falhasSeguidas >= regras.falhasParaRetirada ? 'FALHAS' : null);
    if (motivo === null || this.estaRetirado(agora)) {
      this.atualizar(agora, { falhasSeguidas });
      return null;
    }
    const ate = new Date(agora.getTime() + regras.retiradaSegundos * 1000);
    this.atualizar(agora, { falhasSeguidas: 0, retiradoAte: ate, motivoRetirada: motivo });
    return { ate, motivo };
  }

  /** Chamada bem-sucedida zera as falhas seguidas (RF23). */
  registrarSucesso(agora: Date): boolean {
    if (this.props.falhasSeguidas === 0) return false;
    this.atualizar(agora, { falhasSeguidas: 0 });
    return true;
  }

  /**
   * Grava o saldo lido (RF24). Devolve `true` quando o saldo em reais acaba de cruzar para
   * baixo do limite (alerta uma vez); voltar para cima rearma o alerta.
   */
  registrarSaldo(
    saldo: Dinheiro,
    saldoBrl: Dinheiro,
    limiteAlertaCentavos: bigint,
    agora: Date,
  ): boolean {
    const abaixo = saldoBrl.centavos < limiteAlertaCentavos;
    const alertar = abaixo && this.props.alertaSaldoEnviadoEm === null;
    this.atualizar(agora, {
      saldo: {
        centavos: saldo.centavos,
        moeda: saldo.moeda,
        brlCentavos: saldoBrl.centavos,
        lidoEm: agora,
      },
      alertaSaldoEnviadoEm: abaixo ? (this.props.alertaSaldoEnviadoEm ?? agora) : null,
    });
    return alertar;
  }

  private atualizar(agora: Date, mudancas: Partial<PropsProvedor>): void {
    this.props = { ...this.props, ...mudancas, atualizadoEm: agora };
  }
}
