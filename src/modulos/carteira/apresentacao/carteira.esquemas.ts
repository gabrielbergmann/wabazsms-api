import { z } from 'zod';
import { TIPOS_LANCAMENTO } from '../dominio/lancamento.entidade';
import { TIPOS_REFERENCIA } from '../dominio/referencia-lancamento';

// Entradas e contratos de resposta da carteira (spec 004). Valores em centavos, inteiros.

const tipoLancamento = z.enum(TIPOS_LANCAMENTO);
const dia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use o formato AAAA-MM-DD.' })
  .optional();
/** `tipo=RESERVA,CAPTURA` (lista separada por vírgula). */
const listaTipos = z
  .string()
  .transform((texto) => texto.split(',').map((parte) => parte.trim()))
  .pipe(z.array(tipoLancamento).min(1))
  .optional();
const centavos = z.number().int();
const dataIso = z.iso.datetime();

export const filtroExtratoEsquema = z.object({ tipo: listaTipos, de: dia, ate: dia });
export type FiltroExtratoEntrada = z.infer<typeof filtroExtratoEsquema>;

export const listarLancamentosEsquema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(20),
  tipo: listaTipos,
  de: dia,
  ate: dia,
});
export type ListarLancamentosEntrada = z.infer<typeof listarLancamentosEsquema>;

export const aceitarTermosEsquema = z
  .strictObject({ versao: z.string().trim().min(1).max(50) })
  .meta({ id: 'AceitarTermosEntrada' });
export type AceitarTermosEntrada = z.infer<typeof aceitarTermosEsquema>;

export const carteiraResumoEsquema = z
  .object({
    saldoDisponivelCentavos: centavos,
    saldoReservadoCentavos: centavos,
    termos: z.object({ versaoAtual: z.string(), url: z.string(), aceitos: z.boolean() }),
    recarga: z.object({ minimaCentavos: centavos, maximaCentavos: centavos }),
  })
  .meta({ id: 'CarteiraResumo' });
export type CarteiraResumoResposta = z.infer<typeof carteiraResumoEsquema>;

export const lancamentoEsquema = z
  .object({
    id: z.uuid(),
    tipo: tipoLancamento,
    valorCentavos: centavos,
    efeitoDisponivelCentavos: centavos,
    efeitoReservadoCentavos: centavos,
    saldoDisponivelAposCentavos: centavos,
    saldoReservadoAposCentavos: centavos,
    referencia: z.object({ tipo: z.enum(TIPOS_REFERENCIA), id: z.uuid() }),
    descricao: z.string(),
    criadoEm: dataIso,
  })
  .meta({ id: 'Lancamento' });
export type LancamentoResposta = z.infer<typeof lancamentoEsquema>;

export const paginaLancamentosEsquema = z
  .object({
    itens: z.array(lancamentoEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaLancamentos' });
export type PaginaLancamentosResposta = z.infer<typeof paginaLancamentosEsquema>;
