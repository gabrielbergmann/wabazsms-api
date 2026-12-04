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
import { Membro } from '../../dominio/membro.entidade';
import { Organizacao, type TipoDocumentoOrganizacao } from '../../dominio/organizacao.entidade';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';

export interface EntradaOrganizacaoInicial {
  usuarioId: string;
  nome: string;
  documentoTipo: TipoDocumentoOrganizacao;
  documentoNumero: string;
  email: string;
}

/**
 * Organização inicial de quem acabou de completar a conta, com a pessoa como Admin
 * (RF-ORG-01, ADR-003 da spec 002). Participa da transação de quem chama.
 */
@Injectable()
export class CriarOrganizacaoInicialCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
    @Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(entrada: EntradaOrganizacaoInicial): Promise<{ organizacaoId: string }> {
    return this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const organizacao = Organizacao.criar({
        id: this.geradorId.gerar(),
        nome: entrada.nome,
        documentoTipo: entrada.documentoTipo,
        documentoNumero: entrada.documentoNumero,
        emailContato: entrada.email,
        criadaPorUsuarioId: entrada.usuarioId,
        agora,
      });
      await this.organizacoes.inserir(organizacao);
      await this.membros.inserir(
        Membro.criar({
          id: this.geradorId.gerar(),
          organizacaoId: organizacao.id,
          usuarioId: entrada.usuarioId,
          perfil: 'ADMIN',
          agora,
        }),
      );
      await this.auditoria.registrar({
        acao: 'organizacao.criada',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: organizacao.id,
        recursoTipo: 'organizacao',
        recursoId: organizacao.id,
        dados: { origem: 'CADASTRO' },
      });
      return { organizacaoId: organizacao.id };
    });
  }
}
