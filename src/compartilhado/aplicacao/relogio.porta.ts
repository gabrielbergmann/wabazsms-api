export const RELOGIO = Symbol('RELOGIO');

/** Fonte do "agora" para o domínio ser determinístico nos testes. Datas em UTC. */
export interface Relogio {
  agora(): Date;
}
