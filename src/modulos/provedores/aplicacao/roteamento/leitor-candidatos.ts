import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import type { CandidatoRoteamento } from '../../dominio/estrategias';
import type { Provedor } from '../../dominio/provedor.entidade';
import {
  CACHE_OFERTAS,
  type CacheOfertasPorta,
  type OfertaEmCache,
} from '../portas/cache-ofertas.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import {
  REGISTRO_PROVEDORES,
  type RegistroProvedoresPorta,
} from '../portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

export interface CandidatosLidos {
  candidatos: CandidatoRoteamento[];
  provedores: Map<CodigoProvedor, Provedor>;
  ofertas: Map<CodigoProvedor, OfertaEmCache>;
}

/**
 * Monta os candidatos do roteamento só com o banco (ativos, fora da retirada, ainda não usados
 * com número no pedido) e o cache de ofertas e taxas (RF06): nunca chama o fornecedor.
 * Provedor sem oferta no cache conta como indisponível.
 */
@Injectable()
export class LeitorCandidatos {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(CACHE_OFERTAS) private readonly cache: CacheOfertasPorta,
    @Inject(REGISTRO_PROVEDORES) private readonly registro: RegistroProvedoresPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async ler(pedidoId: string | null): Promise<CandidatosLidos> {
    const agora = this.relogio.agora();
    const [todos, usados] = await Promise.all([
      this.provedores.listar(),
      pedidoId === null ? Promise.resolve([]) : this.tentativas.provedoresUsadosComNumero(pedidoId),
    ]);
    const jaUsados = new Set(usados);
    const elegiveis = todos.filter(
      (provedor) =>
        provedor.podeRotear(agora) &&
        this.registro.disponivelNoAmbiente(provedor.codigo) &&
        !jaUsados.has(provedor.id),
    );
    const codigos = elegiveis.map((provedor) => provedor.codigo);
    const [ofertas, taxas] = await Promise.all([
      this.cache.lerOfertas(codigos),
      this.cache.lerTaxas(codigos),
    ]);

    const candidatos: CandidatoRoteamento[] = [];
    for (const provedor of elegiveis) {
      const oferta = ofertas.get(provedor.codigo);
      if (oferta === undefined) continue;
      candidatos.push({
        codigo: provedor.codigo,
        prioridade: provedor.dados.prioridade,
        disponivel: oferta.disponivel,
        custoBrlCentavos: oferta.custoBrlCentavos,
        custoPremiumBrlCentavos: oferta.custoPremiumBrlCentavos,
        taxaEntregaPercentual:
          taxas.get(provedor.codigo)?.percentual ?? this.opcoes.taxaPadraoPercentual,
      });
    }
    return {
      candidatos,
      provedores: new Map(elegiveis.map((provedor) => [provedor.codigo, provedor])),
      ofertas,
    };
  }
}
