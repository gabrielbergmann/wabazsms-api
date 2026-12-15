import type { SessaoResumo } from '../aplicacao/casos-de-uso/listar-sessoes.caso-de-uso';
import type { SessaoAtual } from '../aplicacao/casos-de-uso/obter-sessao-atual.caso-de-uso';
import type { ListaSessoesResposta, SessaoAtualResposta } from './identidade.esquemas';

export function paraSessaoAtualResposta(atual: SessaoAtual): SessaoAtualResposta {
  return {
    usuario: atual.usuario,
    organizacoes: atual.organizacoes,
    organizacaoAtiva: atual.organizacaoAtiva,
    sessao: { id: atual.sessao.id, expiraEm: atual.sessao.expiraEm.toISOString() },
  };
}

export function paraListaSessoesResposta(sessoes: readonly SessaoResumo[]): ListaSessoesResposta {
  return {
    itens: sessoes.map((sessao) => ({
      id: sessao.id,
      tipo: sessao.tipo,
      criadaEm: sessao.criadaEm.toISOString(),
      ultimoUsoEm: sessao.ultimoUsoEm.toISOString(),
      expiraEm: sessao.expiraEm.toISOString(),
      ip: sessao.ip,
      agenteUsuario: sessao.agenteUsuario,
      atual: sessao.atual,
    })),
  };
}
