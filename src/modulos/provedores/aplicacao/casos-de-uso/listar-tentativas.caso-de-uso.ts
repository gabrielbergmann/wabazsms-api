import { Inject, Injectable } from '@nestjs/common';
import { ErroValidacao, type CampoInvalido } from '../../../../compartilhado/dominio/erro-dominio';
import type { Moeda } from '../../../../compartilhado/dominio/dinheiro';
import { type CodigoProvedor, ehCodigoProvedor } from '../../dominio/codigo-provedor';
import { CotacaoDolar } from '../../dominio/cotacao-dolar';
import type { CategoriaErroProvedor } from '../../dominio/erro-provedor';
import {
  type MotivoEncerramento,
  STATUS_TENTATIVA,
  type StatusTentativa,
} from '../../dominio/tentativa.entidade';
import {
  type FiltroTentativas,
  TENTATIVA_REPOSITORIO,
  type TentativaRepositorio,
} from '../portas/tentativa.repositorio';

const TAMANHO_MAXIMO = 100;

export interface ListarTentativasEntrada {
  pagina: number;
  tamanho: number;
  provedor?: string;
  status?: string;
  de?: Date;
  ate?: Date;
  organizacaoId?: string;
  /** Spec 010 (RF21): tentativas de um pedido. */
  pedidoId?: string;
}

/** Linha do painel de tentativas (010): inclui provedor e custos, nunca o código do SMS. */
export interface TentativaPainel {
  id: string;
  pedidoId: string;
  organizacaoId: string;
  provedor: CodigoProvedor;
  ordem: number;
  premium: boolean;
  status: StatusTentativa;
  motivoEncerramento: MotivoEncerramento | null;
  motivoFalha: CategoriaErroProvedor | null;
  numeroTelefone: string | null;
  operadora: string | null;
  custoCentavos: number | null;
  custoMoeda: Moeda | null;
  cotacao: string | null;
  custoBrlCentavos: number | null;
  custoAdicionalBrlCentavos: number;
  codigoRecebido: boolean;
  codigoRecebidoEm: string | null;
  criadoEm: string;
  finalizadaEm: string | null;
}

export interface PaginaTentativas {
  itens: TentativaPainel[];
  pagina: number;
  tamanho: number;
  total: number;
}

/** Lista tentativas com filtros para o painel da plataforma (RF27, spec 010). */
@Injectable()
export class ListarTentativasCasoDeUso {
  constructor(@Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio) {}

  async executar(entrada: ListarTentativasEntrada): Promise<PaginaTentativas> {
    const filtro = validar(entrada);
    const { itens, total } = await this.tentativas.listar(filtro);
    return {
      itens: itens.map(({ tentativa, provedor }) => {
        const dados = tentativa.dados;
        return {
          id: dados.id,
          pedidoId: dados.pedidoId,
          organizacaoId: dados.organizacaoId,
          provedor,
          ordem: dados.ordem,
          premium: dados.premium,
          status: dados.status,
          motivoEncerramento: dados.motivoEncerramento,
          motivoFalha: dados.motivoFalha,
          numeroTelefone: dados.numeroTelefone,
          operadora: dados.operadora,
          custoCentavos: dados.custoCentavos === null ? null : Number(dados.custoCentavos),
          custoMoeda: dados.custoMoeda,
          cotacao:
            dados.cotacaoMicro === null ? null : CotacaoDolar.formatarMicro(dados.cotacaoMicro),
          custoBrlCentavos: dados.custoBrlCentavos === null ? null : Number(dados.custoBrlCentavos),
          custoAdicionalBrlCentavos: Number(dados.custoAdicionalBrlCentavos),
          codigoRecebido: dados.codigoRecebidoEm !== null,
          codigoRecebidoEm: dados.codigoRecebidoEm?.toISOString() ?? null,
          criadoEm: dados.criadoEm.toISOString(),
          finalizadaEm: dados.finalizadaEm?.toISOString() ?? null,
        };
      }),
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
      total,
    };
  }
}

function validar(entrada: ListarTentativasEntrada): FiltroTentativas {
  const erros: CampoInvalido[] = [];
  if (!Number.isInteger(entrada.pagina) || entrada.pagina < 1) {
    erros.push({ campo: 'pagina', mensagem: 'Use um número inteiro a partir de 1.' });
  }
  if (
    !Number.isInteger(entrada.tamanho) ||
    entrada.tamanho < 1 ||
    entrada.tamanho > TAMANHO_MAXIMO
  ) {
    erros.push({
      campo: 'tamanho',
      mensagem: `Use um número inteiro de 1 a ${String(TAMANHO_MAXIMO)}.`,
    });
  }
  if (entrada.provedor !== undefined && !ehCodigoProvedor(entrada.provedor)) {
    erros.push({ campo: 'provedor', mensagem: 'Provedor desconhecido.' });
  }
  const status = STATUS_TENTATIVA.find((valor) => valor === entrada.status);
  if (entrada.status !== undefined && status === undefined) {
    erros.push({ campo: 'status', mensagem: 'Status desconhecido.' });
  }
  if (entrada.de !== undefined && entrada.ate !== undefined && entrada.de > entrada.ate) {
    erros.push({ campo: 'de', mensagem: 'A data inicial precisa ser anterior à final.' });
  }
  if (erros.length > 0) throw new ErroValidacao(erros);

  const filtro: FiltroTentativas = { pagina: entrada.pagina, tamanho: entrada.tamanho };
  if (entrada.provedor !== undefined && ehCodigoProvedor(entrada.provedor)) {
    filtro.provedor = entrada.provedor;
  }
  if (status !== undefined) filtro.status = status;
  if (entrada.de !== undefined) filtro.de = entrada.de;
  if (entrada.ate !== undefined) filtro.ate = entrada.ate;
  if (entrada.organizacaoId !== undefined) filtro.organizacaoId = entrada.organizacaoId;
  if (entrada.pedidoId !== undefined) filtro.pedidoId = entrada.pedidoId;
  return filtro;
}
