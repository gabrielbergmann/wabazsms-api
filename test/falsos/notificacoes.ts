import type { PermissaoOrganizacao } from '../../src/compartilhado/dominio/permissoes';
import type { DestinatariosPorta } from '../../src/modulos/notificacoes/aplicacao/portas/destinatarios.porta';
import type {
  EscopoNotificacoes,
  FiltroNotificacoes,
  NotificacaoRepositorio,
  PaginaNotificacoesRepositorio,
} from '../../src/modulos/notificacoes/aplicacao/portas/notificacao.repositorio';
import type {
  SituacaoFluxo,
  ValidadorSessaoPorta,
} from '../../src/modulos/notificacoes/aplicacao/portas/validador-sessao.porta';
import { Notificacao } from '../../src/modulos/notificacoes/dominio/notificacao.entidade';

/** Repositório em memória com as mesmas regras do Prisma (deduplicação, escopo, ordem). */
export class NotificacoesMemoria implements NotificacaoRepositorio {
  readonly itens = new Map<string, Notificacao>();
  /** Lotes pedidos ao `apagarAntigas`, para conferir o laço da limpeza. */
  readonly lotesApagados: number[] = [];

  inserirNovas(notificacoes: readonly Notificacao[]): Promise<Notificacao[]> {
    const gravadas: Notificacao[] = [];
    for (const nova of notificacoes) {
      const { usuarioId, chaveDeduplicacao } = nova.paraProps();
      const duplicada = [...this.itens.values()].some((existente) => {
        const props = existente.paraProps();
        return props.usuarioId === usuarioId && props.chaveDeduplicacao === chaveDeduplicacao;
      });
      if (duplicada) continue;
      this.itens.set(nova.id, Notificacao.reconstituir(nova.paraProps()));
      gravadas.push(nova);
    }
    return Promise.resolve(gravadas);
  }

  private doEscopo(escopo: EscopoNotificacoes): Notificacao[] {
    return [...this.itens.values()]
      .filter((notificacao) => {
        const props = notificacao.paraProps();
        return (
          props.usuarioId === escopo.usuarioId &&
          (props.organizacaoId === null || props.organizacaoId === escopo.organizacaoId)
        );
      })
      .sort((a, b) => b.paraProps().criadoEm.getTime() - a.paraProps().criadoEm.getTime());
  }

  listar(filtro: FiltroNotificacoes): Promise<PaginaNotificacoesRepositorio> {
    const todas = this.doEscopo(filtro);
    const naoLidas = todas.filter((notificacao) => notificacao.paraProps().lidaEm === null);
    const base = filtro.apenasNaoLidas ? naoLidas : todas;
    const inicio = (filtro.pagina - 1) * filtro.tamanho;
    return Promise.resolve({
      itens: base.slice(inicio, inicio + filtro.tamanho),
      total: base.length,
      totalNaoLidas: naoLidas.length,
    });
  }

  private marcar(notificacao: Notificacao, agora: Date): boolean {
    const props = notificacao.paraProps();
    if (props.lidaEm !== null) return false;
    this.itens.set(props.id, Notificacao.reconstituir({ ...props, lidaEm: agora }));
    return true;
  }

  marcarLida(usuarioId: string, id: string, agora: Date): Promise<boolean> {
    const notificacao = this.itens.get(id);
    if (notificacao?.usuarioId !== usuarioId) return Promise.resolve(false);
    this.marcar(notificacao, agora);
    return Promise.resolve(true);
  }

  marcarTodasLidas(escopo: EscopoNotificacoes, agora: Date): Promise<number> {
    const marcadas = this.doEscopo(escopo).filter((notificacao) => this.marcar(notificacao, agora));
    return Promise.resolve(marcadas.length);
  }

  apagarAntigas(limite: Date, lote: number): Promise<number> {
    const antigas = [...this.itens.values()]
      .filter((notificacao) => notificacao.paraProps().criadoEm < limite)
      .slice(0, lote);
    for (const notificacao of antigas) this.itens.delete(notificacao.id);
    this.lotesApagados.push(antigas.length);
    return Promise.resolve(antigas.length);
  }

  daUsuario(usuarioId: string): Notificacao[] {
    return [...this.itens.values()].filter((notificacao) => notificacao.usuarioId === usuarioId);
  }
}

/** Destinatários fixos por organização, permissão e perfil, com membros e usuários ativos. */
export class DestinatariosFalsos implements DestinatariosPorta {
  readonly porPermissao = new Map<string, string[]>();
  readonly porPerfil = new Map<string, string[]>();
  readonly membrosAtivosPorOrganizacao = new Map<string, Set<string>>();
  readonly usuariosAtivosIds = new Set<string>();

  comPermissao(organizacaoId: string, permissao: PermissaoOrganizacao): Promise<string[]> {
    return Promise.resolve(this.porPermissao.get(`${organizacaoId}:${permissao}`) ?? []);
  }

  comPerfilPlataforma(perfil: 'SUPER_ADMIN' | 'SUPORTE'): Promise<string[]> {
    return Promise.resolve(this.porPerfil.get(perfil) ?? []);
  }

  membrosAtivos(organizacaoId: string, usuarioIds: readonly string[]): Promise<string[]> {
    const ativos = this.membrosAtivosPorOrganizacao.get(organizacaoId) ?? new Set<string>();
    return Promise.resolve(usuarioIds.filter((id) => ativos.has(id)));
  }

  usuariosAtivos(usuarioIds: readonly string[]): Promise<string[]> {
    return Promise.resolve(usuarioIds.filter((id) => this.usuariosAtivosIds.has(id)));
  }
}

/** Devolve as situações em ordem (a última se repete); `Error` na fila vira rejeição. */
export class ValidadorSessaoFalso implements ValidadorSessaoPorta {
  chamadas = 0;
  constructor(private readonly respostas: (SituacaoFluxo | Error)[] = ['VALIDA']) {}

  situacao(): Promise<SituacaoFluxo> {
    const resposta = this.respostas[Math.min(this.chamadas, this.respostas.length - 1)];
    this.chamadas += 1;
    if (resposta === undefined) return Promise.resolve('VALIDA');
    return resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta);
  }
}
