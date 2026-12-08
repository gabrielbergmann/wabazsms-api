import { Inject, Injectable } from '@nestjs/common';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import {
  PROVEDORES_PLATAFORMA,
  type ProvedorPlataforma,
  type ProvedoresPlataformaPorta,
} from '../portas/provedores-plataforma.porta';

/** Busca o provedor pelo código do catálogo (sem diferenciar maiúsculas). */
export async function provedorPorCodigo(
  provedores: ProvedoresPlataformaPorta,
  codigo: string,
): Promise<ProvedorPlataforma> {
  const procurado = codigo.trim().toUpperCase();
  const provedor = (await provedores.listar()).find((item) => item.codigo === procurado);
  if (provedor === undefined) throw PlataformaErros.provedorNaoEncontrado();
  return provedor;
}

/** Um provedor pelo código (RF06); fora do catálogo: `PLATAFORMA_PROVEDOR_NAO_ENCONTRADO`. */
@Injectable()
export class ObterProvedorPlataformaCasoDeUso {
  constructor(
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
  ) {}

  executar(entrada: { codigo: string }): Promise<ProvedorPlataforma> {
    return provedorPorCodigo(this.provedores, entrada.codigo);
  }
}
