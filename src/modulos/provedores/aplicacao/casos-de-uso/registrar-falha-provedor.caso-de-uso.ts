import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { CategoriaErroProvedor } from '../../dominio/erro-provedor';
import type { Retirada } from '../../dominio/provedor.entidade';
import {
  NOTIFICADOR_PLATAFORMA,
  type NotificadorPlataformaPorta,
} from '../portas/notificador-plataforma.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';

const DESCRICAO_MOTIVO: Record<Retirada['motivo'], string> = {
  FALHAS: 'falhas seguidas',
  SEM_SALDO: 'sem saldo',
  CREDENCIAL_INVALIDA: 'credencial inválida',
};

/**
 * Conta uma falha do provedor e o retira do roteamento quando a regra manda (RF23, ADR-009),
 * com auditoria do sistema e aviso aos Super Admins depois do commit.
 */
@Injectable()
export class RegistrarFalhaProvedorCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(NOTIFICADOR_PLATAFORMA) private readonly notificador: NotificadorPlataformaPorta,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(entrada: {
    provedorId: string;
    categoria: CategoriaErroProvedor;
  }): Promise<Retirada | null> {
    return this.transacao.emTransacao(async () => {
      const provedor = await this.provedores.bloquearPorId(entrada.provedorId);
      if (provedor === null) return null;
      const agora = this.relogio.agora();
      const retirada = provedor.registrarFalha(
        entrada.categoria,
        {
          falhasParaRetirada: this.opcoes.falhasParaRetirada,
          retiradaSegundos: this.opcoes.retiradaSegundos,
        },
        agora,
      );
      await this.provedores.salvar(provedor);
      if (retirada === null) return null;

      await this.auditoria.registrar({
        acao: 'provedores.retirado',
        atorTipo: 'SISTEMA',
        recursoTipo: 'provedor',
        recursoId: provedor.codigo,
        dados: { motivo: retirada.motivo, ate: retirada.ate.toISOString() },
      });
      const minutos = Math.round(this.opcoes.retiradaSegundos / 60);
      this.transacao.aposConfirmar(() =>
        this.notificador.notificarSuperAdmins({
          tipo: 'provedores.retirado',
          provedor: provedor.codigo,
          titulo: 'Provedor fora do roteamento',
          mensagem: `O provedor ${provedor.dados.nome} saiu do roteamento por ${String(minutos)} min: ${DESCRICAO_MOTIVO[retirada.motivo]}`,
          link: '/admin/provedores',
        }),
      );
      return retirada;
    });
  }
}
