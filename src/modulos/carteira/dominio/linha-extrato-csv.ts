import type { Lancamento } from './lancamento.entidade';
import { formatarDataHoraSaoPaulo } from '../../../compartilhado/dominio/fuso-sao-paulo';

/** Cabeçalho do CSV do extrato (RF15). */
export const CABECALHO_CSV_EXTRATO = [
  'data',
  'tipo',
  'descricao',
  'valor',
  'saldo_disponivel',
  'saldo_reservado',
  'referencia_tipo',
  'referencia_id',
] as const;

/** BOM UTF-8 no início do arquivo (Excel em português abre sem quebrar acentos). */
export const BOM_UTF8 = '﻿';

/** `-13,00`: reais com vírgula, sem separador de milhar. */
export function formatarCentavosCsv(centavos: bigint): string {
  const negativo = centavos < 0n;
  const absoluto = negativo ? -centavos : centavos;
  const fracao = (absoluto % 100n).toString().padStart(2, '0');
  return `${negativo ? '-' : ''}${(absoluto / 100n).toString()},${fracao}`;
}

const INICIO_DE_FORMULA = /^[=+\-@\t\r]/;

/**
 * Célula de texto segura (RF16, OWASP CSV Injection): prefixa `'` quando começa com `=`, `+`,
 * `-`, `@`, tabulação ou retorno, e põe entre aspas (RFC 4180) quando precisa.
 */
export function celulaTextoCsv(texto: string): string {
  const neutro = INICIO_DE_FORMULA.test(texto) ? `'${texto}` : texto;
  if (!/[";\r\n]/.test(neutro) && neutro === texto) return neutro;
  return `"${neutro.replaceAll('"', '""')}"`;
}

/**
 * Uma linha do CSV. `valor` é o efeito no disponível; na `CAPTURA` (efeito zero no disponível)
 * é o efeito no reservado, para o cliente ver o que foi cobrado.
 */
export function linhaExtratoCsv(lancamento: Lancamento): string {
  const props = lancamento.paraProps();
  const efeito =
    props.tipo === 'CAPTURA' ? props.efeitoReservado.centavos : props.efeitoDisponivel.centavos;
  return [
    formatarDataHoraSaoPaulo(props.criadoEm),
    props.tipo,
    celulaTextoCsv(props.descricao),
    formatarCentavosCsv(efeito),
    formatarCentavosCsv(props.saldoDisponivelApos.centavos),
    formatarCentavosCsv(props.saldoReservadoApos.centavos),
    props.referencia.tipo,
    props.referencia.id,
  ].join(';');
}
