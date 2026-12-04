import { StandardSchemaValidationPipe } from '@nestjs/common';
import { z } from 'zod';
import { type CampoInvalido, ErroValidacao } from '../../dominio/erro-dominio';

// Mensagens do Zod em português (o `detail` e os `erros` vão para o usuário).
z.config(z.locales.pt());

interface SegmentoCaminho {
  readonly key: PropertyKey;
}

/** Recorte estrutural de um problema do Standard Schema. */
export interface ProblemaValidacao {
  readonly message: string;
  readonly path?: readonly (PropertyKey | SegmentoCaminho)[] | undefined;
}

function textoDaChave(chave: PropertyKey): string {
  return typeof chave === 'symbol' ? (chave.description ?? '') : String(chave);
}

/** `itens.0.nome`; vazio quando o problema é no valor inteiro. */
export function campoDoProblema(problema: ProblemaValidacao): string {
  return (problema.path ?? [])
    .map((segmento) =>
      typeof segmento === 'object' ? textoDaChave(segmento.key) : textoDaChave(segmento),
    )
    .join('.');
}

export function erroValidacaoDosProblemas(problemas: readonly ProblemaValidacao[]): ErroValidacao {
  const erros: CampoInvalido[] = problemas.map((problema) => ({
    campo: campoDoProblema(problema),
    mensagem: problema.message,
  }));
  return new ErroValidacao(erros);
}

/** Pipe global: valida `@Body/@Query/@Param({ schema })` com Zod e lança ErroValidacao (RF08). */
export function criarPipeValidacao(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({ exceptionFactory: erroValidacaoDosProblemas });
}
