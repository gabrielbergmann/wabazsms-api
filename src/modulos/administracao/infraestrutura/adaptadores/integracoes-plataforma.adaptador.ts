import { Injectable } from '@nestjs/common';
import { ListarChavesApiCasoDeUso } from '../../../integracoes/aplicacao/casos-de-uso/listar-chaves-api.caso-de-uso';
import { ListarAtivacoesWabaCasoDeUso } from '../../../meta/aplicacao/casos-de-uso/listar-ativacoes-waba.caso-de-uso';
import { ListarBmsCasoDeUso } from '../../../meta/aplicacao/casos-de-uso/listar-bms.caso-de-uso';
import type {
  AtivacaoWabaPlataforma,
  IntegracoesPlataformaPorta,
} from '../../aplicacao/portas/integracoes-plataforma.porta';
import { aoRecusar } from './erros-donos';

/** Com a Meta desativada (`META_HABILITADA=false`) as contagens e a ativação ficam `null`. */
const META_DESATIVADA = ['META_INTEGRACAO_DESATIVADA'];

/** Meta (007) e chaves de API (009) pelos casos de uso exportados dos donos. */
@Injectable()
export class IntegracoesPlataformaAdaptador implements IntegracoesPlataformaPorta {
  constructor(
    private readonly listarBms: ListarBmsCasoDeUso,
    private readonly listarAtivacoes: ListarAtivacoesWabaCasoDeUso,
    private readonly listarChaves: ListarChavesApiCasoDeUso,
  ) {}

  async contarBms(organizacaoId: string): Promise<number | null> {
    const bms = await aoRecusar(this.listarBms.executar({ organizacaoId }), META_DESATIVADA, null);
    return bms === null ? null : bms.length;
  }

  async ativacaoDoPedido(
    organizacaoId: string,
    pedidoId: string,
  ): Promise<AtivacaoWabaPlataforma | null> {
    const pagina = await aoRecusar(
      this.listarAtivacoes.executar({ organizacaoId, pedidoId, pagina: 1, tamanho: 1 }),
      META_DESATIVADA,
      null,
    );
    const ativacao = pagina?.itens[0];
    if (ativacao === undefined) return null;
    return {
      id: ativacao.id,
      etapa: ativacao.etapa,
      status: ativacao.status,
      nomeExibicao: ativacao.nomeExibicao,
      numeroTelefone: ativacao.numeroTelefone,
      erro: ativacao.erro,
      criadoEm: ativacao.criadoEm,
      atualizadoEm: ativacao.atualizadoEm,
    };
  }

  async contarChavesAtivas(organizacaoId: string): Promise<number> {
    const chaves = await this.listarChaves.executar({ organizacaoId });
    return chaves.filter((chave) => chave.situacao === 'ATIVA').length;
  }
}
