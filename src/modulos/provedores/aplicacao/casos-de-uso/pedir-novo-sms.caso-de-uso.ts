import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ErroProvedor } from '../../dominio/erro-provedor';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { RegistrarFalhaProvedorCasoDeUso } from './registrar-falha-provedor.caso-de-uso';

/**
 * Pede um novo SMS ao fornecedor (RF22): só em tentativa com código, dentro do prazo e em
 * provedor que suporta. Registra o custo adicional estimado (⌈custo em reais × % ÷ 100⌉) e
 * retoma a consulta periódica com uma cadeia nova.
 */
@Injectable()
export class PedirNovoSmsCasoDeUso {
  constructor(
    private readonly registrarFalha: RegistrarFalhaProvedorCasoDeUso,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  async executar(entrada: { tentativaId: string }): Promise<{ novoSmsSolicitadoEm: Date }> {
    const tentativa = await this.tentativas.buscarPorId(entrada.tentativaId);
    if (tentativa === null) throw ProvedoresErros.tentativaNaoEncontrada(entrada.tentativaId);
    const provedor = await this.provedores.buscarPorId(tentativa.dados.provedorId);
    const referencia = tentativa.dados.referenciaExterna;
    if (provedor === null || referencia === null) {
      throw ProvedoresErros.novoSmsIndisponivel('SEM_NUMERO');
    }
    const adaptador = this.registro.adaptadorPara(provedor);
    const capacidades = adaptador.capacidades();
    if (!capacidades.suportaNovoSms) throw ProvedoresErros.novoSmsIndisponivel('NAO_SUPORTADO');
    if (!tentativa.podePedirNovoSms(this.relogio.agora())) {
      throw ProvedoresErros.novoSmsIndisponivel('ESTADO');
    }

    try {
      await adaptador.pedirNovoSms(referencia);
    } catch (erro) {
      if (!(erro instanceof ErroProvedor)) throw erro;
      await this.registrarFalha.executar({ provedorId: provedor.id, categoria: erro.categoria });
      throw ProvedoresErros.integracaoIndisponivel({
        operacao: 'novo_sms',
        categoria: erro.categoria,
      });
    }

    const custoBase = tentativa.dados.custoBrlCentavos ?? 0n;
    const custoAdicional = dividirParaCima(
      custoBase * BigInt(capacidades.custoNovoSmsPercentual),
      100n,
    );
    const agora = this.relogio.agora();
    await this.transacao.emTransacao(async () => {
      const bloqueada = await this.tentativas.bloquearPorId(tentativa.id);
      if (bloqueada?.podePedirNovoSms(agora) !== true) {
        throw ProvedoresErros.novoSmsIndisponivel('ESTADO');
      }
      bloqueada.registrarNovoSms(custoAdicional, agora);
      await this.tentativas.salvar(bloqueada);
      this.transacao.aposConfirmar(() =>
        this.agendador.agendarConsulta(
          tentativa.id,
          capacidades.intervaloConsultaSegundos * 1000,
          agora.getTime(),
        ),
      );
    });
    return { novoSmsSolicitadoEm: agora };
  }
}

function dividirParaCima(dividendo: bigint, divisor: bigint): bigint {
  const quociente = dividendo / divisor;
  return dividendo % divisor > 0n ? quociente + 1n : quociente;
}
