import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { CotacaoDolar } from '../../dominio/cotacao-dolar';
import { ErroProvedor } from '../../dominio/erro-provedor';
import type { Provedor } from '../../dominio/provedor.entidade';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import {
  NOTIFICADOR_PLATAFORMA,
  type NotificadorPlataformaPorta,
} from '../portas/notificador-plataforma.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { ConsultarCotacaoVigenteCasoDeUso } from './consultar-cotacao-vigente.caso-de-uso';
import { exigirCodigoProvedor } from './provedor-alteravel';
import { RegistrarFalhaProvedorCasoDeUso } from './registrar-falha-provedor.caso-de-uso';

export interface SaldoAtualizado {
  codigo: string;
  saldoCentavos: bigint;
  saldoBrlCentavos: bigint;
  alertaEnviado: boolean;
}

/**
 * Lê o saldo dos provedores ativos (fluxo 6; RF24), mesmo retirados (é como se percebe a
 * recarga), converte para reais e avisa os Super Admins uma vez quando cruza o limite. Com
 * `codigo`, atualiza só aquele (ação manual da 010) e falha com 502 se o fornecedor falhar.
 */
@Injectable()
export class AtualizarSaldosCasoDeUso {
  constructor(
    private readonly cotacaoVigente: ConsultarCotacaoVigenteCasoDeUso,
    private readonly registrarFalha: RegistrarFalhaProvedorCasoDeUso,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(NOTIFICADOR_PLATAFORMA) private readonly notificador: NotificadorPlataformaPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(entrada: { codigo?: string } = {}): Promise<SaldoAtualizado[]> {
    const { cotacao } = await this.cotacaoVigente.executar();
    if (entrada.codigo !== undefined) {
      const codigo = exigirCodigoProvedor(entrada.codigo);
      const provedor = await this.provedores.buscarPorCodigo(codigo);
      if (provedor === null) throw ProvedoresErros.credencialAusente(codigo);
      const resultado = await this.atualizar(provedor, cotacao);
      if (resultado instanceof ErroProvedor) {
        throw ProvedoresErros.integracaoIndisponivel({
          operacao: 'saldo',
          provedor: codigo,
          categoria: resultado.categoria,
        });
      }
      return [resultado];
    }

    const ativos = (await this.provedores.listar()).filter(
      (provedor) => provedor.dados.ativo && this.registro.disponivelNoAmbiente(provedor.codigo),
    );
    const resultados = await Promise.all(
      ativos.map((provedor) => this.atualizar(provedor, cotacao)),
    );
    return resultados.filter(
      (resultado): resultado is SaldoAtualizado => !(resultado instanceof ErroProvedor),
    );
  }

  private async atualizar(
    provedor: Provedor,
    cotacao: CotacaoDolar,
  ): Promise<SaldoAtualizado | ErroProvedor> {
    let saldo: Dinheiro;
    try {
      saldo = await this.registro.adaptadorPara(provedor).consultarSaldo();
    } catch (erro) {
      if (!(erro instanceof ErroProvedor)) throw erro;
      await this.registrarFalha.executar({ provedorId: provedor.id, categoria: erro.categoria });
      return erro;
    }
    const saldoBrl = cotacao.converterParaReais(saldo);
    const alertaEnviado = await this.transacao.emTransacao(async () => {
      const bloqueado = await this.provedores.bloquearPorId(provedor.id);
      if (bloqueado === null) return false;
      const alertar = bloqueado.registrarSaldo(
        saldo,
        saldoBrl,
        this.opcoes.saldoAlertaCentavos,
        this.relogio.agora(),
      );
      await this.provedores.salvar(bloqueado);
      if (alertar) {
        this.transacao.aposConfirmar(() =>
          this.notificador.notificarSuperAdmins({
            tipo: 'provedores.saldo_baixo',
            provedor: bloqueado.codigo,
            titulo: 'Saldo baixo em provedor',
            mensagem: `Saldo baixo no provedor ${bloqueado.dados.nome}: ${saldoBrl.formatar()}`,
            link: '/admin/provedores',
          }),
        );
      }
      return alertar;
    });
    return {
      codigo: provedor.codigo,
      saldoCentavos: saldo.centavos,
      saldoBrlCentavos: saldoBrl.centavos,
      alertaEnviado,
    };
  }
}
