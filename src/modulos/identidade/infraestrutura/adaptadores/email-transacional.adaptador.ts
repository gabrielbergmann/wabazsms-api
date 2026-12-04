import { Injectable } from '@nestjs/common';
import { EnfileirarEmailCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/enfileirar-email.caso-de-uso';
import type {
  EmailIdentidade,
  EmailTransacionalPorta,
} from '../../aplicacao/portas/email-transacional.porta';

/** Ponte para o módulo notificacoes: o link com token vai como parâmetro sensível (ADR-011). */
@Injectable()
export class EmailTransacionalAdaptador implements EmailTransacionalPorta {
  constructor(private readonly enfileirarEmail: EnfileirarEmailCasoDeUso) {}

  enfileirar(email: EmailIdentidade): Promise<void> {
    const base = { modelo: email.modelo, para: email.para, idAssunto: email.idAssunto };
    switch (email.modelo) {
      case 'CONFIRMACAO_EMAIL':
      case 'REDEFINICAO_SENHA':
        return this.enfileirarEmail.executar({
          ...base,
          parametros: { nome: email.nome },
          parametrosSensiveis: { link: email.link },
        });
      case 'SENHA_ALTERADA':
        return this.enfileirarEmail.executar({ ...base, parametros: { nome: email.nome } });
      case 'DOIS_FATORES_ALTERADO':
        return this.enfileirarEmail.executar({
          ...base,
          parametros: { nome: email.nome, acao: email.acao },
        });
    }
  }
}
