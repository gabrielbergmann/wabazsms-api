export const GERADOR_PIN = Symbol('GERADOR_PIN');

/** PIN de seis dígitos de gerador criptográfico (DP-04, ADR-006). */
export interface GeradorPinPorta {
  gerar(): string;
}
