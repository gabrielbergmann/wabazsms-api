import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { exigirVersaoAtual } from '../../dominio/termos';
import { OPCOES_CARTEIRA, type OpcoesCarteira } from '../opcoes-carteira';
import {
  TERMOS_ACEITE_REPOSITORIO,
  type TermosAceiteRepositorio,
} from '../portas/termos-aceite.repositorio';

export interface EntradaAceitarTermos {
  usuarioId: string;
  organizacaoId: string;
  versao: string;
  ip: string | null;
  rastreio?: string;
}

/**
 * RF17 (ADR-007): aceite da versão atual dos Termos pelo usuário, com auditoria
 * `carteira.termos_aceitos`. Aceitar de novo a mesma versão não duplica nada.
 */
@Injectable()
export class AceitarTermosCasoDeUso {
  constructor(
    @Inject(TERMOS_ACEITE_REPOSITORIO) private readonly termos: TermosAceiteRepositorio,
    @Inject(OPCOES_CARTEIRA) private readonly opcoes: OpcoesCarteira,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaAceitarTermos): Promise<void> {
    exigirVersaoAtual(entrada.versao, this.opcoes.termosVersaoAtual);
    await this.transacao.emTransacao(async () => {
      const id = this.geradorId.gerar();
      const criado = await this.termos.registrar({
        id,
        usuarioId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        versao: entrada.versao,
        ip: entrada.ip,
        aceitoEm: this.relogio.agora(),
      });
      if (!criado) return;
      await this.auditoria.registrar({
        acao: 'carteira.termos_aceitos',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'termos_aceite',
        recursoId: id,
        ...(entrada.ip === null ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: { versao: entrada.versao },
      });
    });
  }
}
