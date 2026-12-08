import { Injectable } from '@nestjs/common';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { CancelarTentativaCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/cancelar-tentativa.caso-de-uso';
import { ConcluirTentativaCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/concluir-tentativa.caso-de-uso';
import { ConsultarDisponibilidadeNiveisCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/consultar-disponibilidade-niveis.caso-de-uso';
import { ConsultarTentativaCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/consultar-tentativa.caso-de-uso';
import { ListarTentativasDoPedidoCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/listar-tentativas-do-pedido.caso-de-uso';
import { PedirNovoSmsCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/pedir-novo-sms.caso-de-uso';
import { SolicitarNumeroCasoDeUso } from '../../../provedores/aplicacao/casos-de-uso/solicitar-numero.caso-de-uso';
import type { TentativaVisao } from '../../../provedores/aplicacao/casos-de-uso/tentativa-visao';
import type {
  MotivoCancelamentoNumero,
  NumeroObtido,
  NumerosPorta,
  ResultadoCancelamentoNumero,
  SolicitacaoNumero,
  TentativaNumero,
} from '../../aplicacao/portas/numeros.porta';
import type { NivelPedido } from '../../dominio/nivel';
import { PedidosErros } from '../../dominio/pedidos.erros';

function eErro(erro: unknown, codigo: string): erro is ErroDominio {
  return erro instanceof ErroDominio && erro.codigo === codigo;
}

function tentativaDaVisao(visao: TentativaVisao): TentativaNumero {
  return {
    id: visao.id,
    pedidoId: visao.pedidoId,
    ordem: visao.ordem,
    status: visao.status,
    numeroTelefone: visao.numeroTelefone,
    codigo: visao.codigo,
    codigoRecebidoEm: visao.codigoRecebidoEm,
    cancelavelApos: visao.cancelavelApos,
    prazoMaximoProvedorEm: visao.prazoMaximoProvedorEm,
    suportaNovoSms: visao.suportaNovoSms,
  };
}

/**
 * Números pelos casos de uso exportados por `provedores` (005). Descarta a operadora e tudo
 * que identifica o fornecedor (RNF05); traduz as recusas da 005 para o pedido.
 */
@Injectable()
export class NumerosAdaptador implements NumerosPorta {
  constructor(
    private readonly solicitarNumero: SolicitarNumeroCasoDeUso,
    private readonly cancelarTentativa: CancelarTentativaCasoDeUso,
    private readonly concluirTentativa: ConcluirTentativaCasoDeUso,
    private readonly pedirNovoSmsTentativa: PedirNovoSmsCasoDeUso,
    private readonly consultarTentativaCasoDeUso: ConsultarTentativaCasoDeUso,
    private readonly listarTentativasDoPedido: ListarTentativasDoPedidoCasoDeUso,
    private readonly consultarDisponibilidade: ConsultarDisponibilidadeNiveisCasoDeUso,
  ) {}

  async solicitar(solicitacao: SolicitacaoNumero): Promise<NumeroObtido | null> {
    try {
      const numero = await this.solicitarNumero.executar({ ...solicitacao });
      return {
        tentativaId: numero.tentativaId,
        numeroTelefone: numero.numeroTelefone,
        ordem: numero.ordem,
        cancelavelApos: numero.cancelavelApos,
        prazoMaximoProvedorEm: numero.prazoMaximoProvedorEm,
        suportaNovoSms: numero.suportaNovoSms,
      };
    } catch (erro) {
      if (eErro(erro, 'PROVEDORES_SEM_NUMERO_DISPONIVEL')) return null;
      throw erro;
    }
  }

  async cancelar(
    tentativaId: string,
    motivo: MotivoCancelamentoNumero,
  ): Promise<ResultadoCancelamentoNumero> {
    const { resultado } = await this.cancelarTentativa.executar({ tentativaId, motivo });
    return resultado;
  }

  async concluir(tentativaId: string): Promise<void> {
    await this.concluirTentativa.executar({ tentativaId });
  }

  async pedirNovoSms(tentativaId: string): Promise<void> {
    try {
      await this.pedirNovoSmsTentativa.executar({ tentativaId });
    } catch (erro) {
      if (eErro(erro, 'PROVEDORES_NOVO_SMS_INDISPONIVEL')) {
        throw PedidosErros.novoSmsIndisponivel('fornecedor recusou');
      }
      throw erro;
    }
  }

  async consultarTentativa(tentativaId: string): Promise<TentativaNumero> {
    return tentativaDaVisao(await this.consultarTentativaCasoDeUso.executar({ tentativaId }));
  }

  async listarTentativas(pedidoId: string): Promise<TentativaNumero[]> {
    const visoes = await this.listarTentativasDoPedido.executar({ pedidoId });
    return visoes.map(tentativaDaVisao);
  }

  async disponibilidade(
    precos: Partial<Record<NivelPedido, bigint>>,
    pedidoId?: string,
  ): Promise<Record<NivelPedido, boolean>> {
    return this.consultarDisponibilidade.executar({
      precosVendaCentavos: precos,
      ...(pedidoId === undefined ? {} : { pedidoId }),
    });
  }
}
