import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../compartilhado/aplicacao/gerador-id.porta';
import type { EntradaAuditoria } from '../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../compartilhado/aplicacao/relogio.porta';
import { RegistroAuditoria } from '../dominio/registro-auditoria.entidade';
import { AUDITORIA_REPOSITORIO, type AuditoriaRepositorio } from './auditoria.repositorio';

/**
 * Grava uma linha de auditoria. Participa da transação corrente (o repositório usa o cliente
 * da transação), então a auditoria só existe se a ação existir.
 */
@Injectable()
export class RegistrarAuditoriaCasoDeUso {
  constructor(
    @Inject(AUDITORIA_REPOSITORIO) private readonly repositorio: AuditoriaRepositorio,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaAuditoria): Promise<void> {
    const registro = RegistroAuditoria.criar(this.geradorId.gerar(), this.relogio.agora(), entrada);
    await this.repositorio.inserir(registro);
  }
}
