import { rmSync } from 'node:fs';
import { ARQUIVO_AMBIENTE_INTEGRACAO } from './arquivo-ambiente';

export default async function encerrarAmbiente(): Promise<void> {
  const containers = globalThis.containersIntegracao;
  await Promise.all([containers?.postgres.stop(), containers?.redis.stop()]);
  rmSync(ARQUIVO_AMBIENTE_INTEGRACAO, { force: true });
}
