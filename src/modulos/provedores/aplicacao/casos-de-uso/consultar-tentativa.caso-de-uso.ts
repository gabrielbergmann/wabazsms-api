import { Inject, Injectable } from '@nestjs/common';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { type TentativaVisao, visaoDaTentativa } from './tentativa-visao';

/** Lê uma tentativa para o módulo de pedidos, sem dados do fornecedor (contrato da 006). */
@Injectable()
export class ConsultarTentativaCasoDeUso {
  constructor(
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
  ) {}

  async executar(entrada: { tentativaId: string }): Promise<TentativaVisao> {
    const tentativa = await this.tentativas.buscarPorId(entrada.tentativaId);
    if (tentativa === null) throw ProvedoresErros.tentativaNaoEncontrada(entrada.tentativaId);
    const provedor = await this.provedores.buscarPorId(tentativa.dados.provedorId);
    const suportaNovoSms =
      provedor !== null &&
      this.registro.capacidadesDe(provedor.codigo, provedor.dados.configuracao).suportaNovoSms;
    return visaoDaTentativa(tentativa, suportaNovoSms);
  }
}
