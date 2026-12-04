import { redigirCamposSensiveis } from '../../../compartilhado/dominio/campos-sensiveis';

export type TipoAtor = 'USUARIO' | 'CHAVE_API' | 'SISTEMA';

export interface DadosRegistroAuditoria {
  acao: string;
  atorTipo: TipoAtor;
  atorId?: string;
  organizacaoId?: string;
  recursoTipo: string;
  recursoId?: string;
  ip?: string;
  rastreio?: string;
  dados?: Record<string, unknown>;
}

const FORMATO_ACAO = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;

/** Linha imutável da trilha de auditoria (RF-AUD-01). Nunca é alterada depois de criada. */
export class RegistroAuditoria {
  private constructor(
    readonly id: string,
    readonly ocorridoEm: Date,
    readonly conteudo: Readonly<DadosRegistroAuditoria> & { dados: Record<string, unknown> },
  ) {}

  /** Valida o formato `<modulo>.<acao>` e redige campos sensíveis dos dados. */
  static criar(id: string, ocorridoEm: Date, dados: DadosRegistroAuditoria): RegistroAuditoria {
    if (!FORMATO_ACAO.test(dados.acao)) {
      throw new Error(`acao de auditoria fora do formato <modulo>.<acao>: ${dados.acao}`);
    }
    const redigidos = redigirCamposSensiveis(dados.dados ?? {});
    return new RegistroAuditoria(id, ocorridoEm, {
      ...dados,
      dados: typeof redigidos === 'object' && redigidos !== null ? { ...redigidos } : {},
    });
  }
}
