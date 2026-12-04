export const EMAIL_TRANSACIONAL = Symbol('EMAIL_TRANSACIONAL');

export type EmailIdentidade =
  | { modelo: 'CONFIRMACAO_EMAIL'; para: string; idAssunto: string; nome: string; link: string }
  | { modelo: 'REDEFINICAO_SENHA'; para: string; idAssunto: string; nome: string; link: string }
  | { modelo: 'SENHA_ALTERADA'; para: string; idAssunto: string; nome: string }
  | {
      modelo: 'DOIS_FATORES_ALTERADO';
      para: string;
      idAssunto: string;
      nome: string;
      acao: 'ATIVADA' | 'DESATIVADA' | 'CODIGOS_GERADOS';
    };

/** E-mails transacionais da identidade (RF-NOT-01), enfileirados pelo módulo notificacoes. */
export interface EmailTransacionalPorta {
  enfileirar(email: EmailIdentidade): Promise<void>;
}
