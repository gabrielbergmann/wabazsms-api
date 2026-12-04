import type { INestApplicationContext } from '@nestjs/common';

/**
 * Semeador do ambiente local (`pnpm seed:local`). Cada módulo cria o seu em
 * `src/modulos/<modulo>/infraestrutura/<assunto>.semeador.ts` e o registra, na ordem das
 * dependências, em `src/scripts/semeadores.ts`. Deve ser idempotente (rodar duas vezes não
 * duplica nada) e pegar o que precisa com `app.get(...)`.
 */
export interface Semeador {
  readonly nome: string;
  executar(app: INestApplicationContext): Promise<void>;
}

const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** O seed só escreve em serviços desta máquina (compose local). */
export function ehUrlLocal(url: string): boolean {
  return URL.canParse(url) && HOSTS_LOCAIS.has(new URL(url).hostname);
}
