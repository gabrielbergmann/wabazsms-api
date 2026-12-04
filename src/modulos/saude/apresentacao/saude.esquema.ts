import { z } from 'zod';

const estadoDependencia = z.enum(['ok', 'falha']);

export const saudeRespostaEsquema = z
  .object({
    status: z.enum(['ok', 'indisponivel']),
    verificacoes: z.object({ banco: estadoDependencia, redis: estadoDependencia }),
  })
  .meta({ id: 'Saude' });

export type SaudeResposta = z.infer<typeof saudeRespostaEsquema>;
