import type { Provider } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { Observable, Subject, filter } from 'rxjs';
import { GERADOR_ID } from '../../src/compartilhado/aplicacao/gerador-id.porta';
import { GERENCIADOR_TRANSACAO } from '../../src/compartilhado/aplicacao/gerenciador-transacao.porta';
import { REGISTRADOR_AUDITORIA } from '../../src/compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO } from '../../src/compartilhado/aplicacao/relogio.porta';
import {
  ASSINANTE_TEMPO_REAL,
  type AssinanteTempoReal,
  type EventoTempoReal,
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../src/compartilhado/aplicacao/tempo-real.porta';
import {
  OPCOES_ORGANIZACOES,
  type OpcoesOrganizacoes,
} from '../../src/modulos/organizacoes/aplicacao/opcoes-organizacoes';
import {
  CONVITE_REPOSITORIO,
  type ConviteRepositorio,
  type FiltroConvites,
} from '../../src/modulos/organizacoes/aplicacao/portas/convite.repositorio';
import {
  EMAIL_CONVITE,
  type EmailConvite,
  type EmailConvitePorta,
} from '../../src/modulos/organizacoes/aplicacao/portas/email-convite.porta';
import { GERADOR_TOKEN_CONVITE } from '../../src/modulos/organizacoes/aplicacao/portas/gerador-token.porta';
import {
  type AcessoMembro,
  type FiltroMembros,
  MEMBRO_REPOSITORIO,
  type MembroRepositorio,
  type VinculoAtivo,
} from '../../src/modulos/organizacoes/aplicacao/portas/membro.repositorio';
import {
  type FiltroOrganizacoesPlataforma,
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../../src/modulos/organizacoes/aplicacao/portas/organizacao.repositorio';
import {
  SESSOES_PORTA,
  type SessoesPorta,
} from '../../src/modulos/organizacoes/aplicacao/portas/sessoes.porta';
import {
  type UsuarioDaEquipe,
  USUARIOS_PORTA,
  type UsuariosPorta,
} from '../../src/modulos/organizacoes/aplicacao/portas/usuarios.porta';
import { Convite } from '../../src/modulos/organizacoes/dominio/convite.entidade';
import { Membro, type PerfilMembro } from '../../src/modulos/organizacoes/dominio/membro.entidade';
import { Organizacao } from '../../src/modulos/organizacoes/dominio/organizacao.entidade';
import { CASOS_DE_USO_ORGANIZACOES } from '../../src/modulos/organizacoes/organizacoes.modulo';
import { GeradorTokenConviteNode } from '../../src/modulos/organizacoes/infraestrutura/adaptadores/gerador-token-convite.node';
import {
  AGORA_INICIAL,
  AuditoriaFalsa,
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from './identidade';

const paginar = <T>(itens: readonly T[], pagina: number, tamanho: number): T[] =>
  itens.slice((pagina - 1) * tamanho, pagina * tamanho);

/** Guarda cópias, como o banco: mudar a entidade sem `salvar` não altera o repositório. */
export class OrganizacoesMemoria implements OrganizacaoRepositorio {
  readonly itens = new Map<string, Organizacao>();
  bloqueios = 0;
  inserir(organizacao: Organizacao): Promise<void> {
    this.itens.set(organizacao.id, Organizacao.reconstituir(organizacao.paraProps()));
    return Promise.resolve();
  }
  buscarPorId(id: string): Promise<Organizacao | null> {
    const item = this.itens.get(id);
    return Promise.resolve(item === undefined ? null : Organizacao.reconstituir(item.paraProps()));
  }
  async buscarPorIds(ids: readonly string[]): Promise<Organizacao[]> {
    const encontradas = await Promise.all(ids.map((id) => this.buscarPorId(id)));
    return encontradas.filter((organizacao) => organizacao !== null);
  }
  bloquear(id: string): Promise<Organizacao | null> {
    this.bloqueios += 1;
    return this.buscarPorId(id);
  }
  salvar(organizacao: Organizacao): Promise<void> {
    return this.inserir(organizacao);
  }
  listarPlataforma(
    filtro: FiltroOrganizacoesPlataforma,
  ): Promise<{ itens: Organizacao[]; total: number }> {
    const termo = filtro.busca?.trim().toLowerCase() ?? '';
    const digitos = termo.replace(/\D/g, '');
    const filtradas = [...this.itens.values()]
      .map((organizacao) => organizacao.paraProps())
      .filter(
        (props) =>
          termo === '' ||
          props.nome.toLowerCase().includes(termo) ||
          props.emailContato.includes(termo) ||
          (digitos !== '' && props.documentoNumero === digitos),
      )
      .filter((props) => filtro.status === undefined || props.status === filtro.status)
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());
    return Promise.resolve({
      itens: paginar(filtradas, filtro.pagina, filtro.tamanho).map((props) =>
        Organizacao.reconstituir(props),
      ),
      total: filtradas.length,
    });
  }
}

export class MembrosMemoria implements MembroRepositorio {
  readonly itens = new Map<string, Membro>();
  constructor(private readonly organizacoes: OrganizacoesMemoria) {}
  private todos(): Membro[] {
    return [...this.itens.values()].map((membro) => Membro.reconstituir(membro.paraProps()));
  }
  inserir(membro: Membro): Promise<void> {
    this.itens.set(membro.id, Membro.reconstituir(membro.paraProps()));
    return Promise.resolve();
  }
  listarAtivosDoUsuario(usuarioId: string): Promise<VinculoAtivo[]> {
    const ordem = (membro: Membro): number =>
      -(membro.paraProps().ultimoAcessoEm?.getTime() ?? -Number.MAX_SAFE_INTEGER);
    return Promise.resolve(
      this.todos()
        .filter((membro) => membro.usuarioId === usuarioId && membro.ehAtivo())
        .sort(
          (a, b) =>
            ordem(a) - ordem(b) ||
            a.paraProps().criadoEm.getTime() - b.paraProps().criadoEm.getTime(),
        )
        .flatMap((membro) => {
          const organizacao = this.organizacoes.itens.get(membro.organizacaoId);
          return organizacao === undefined
            ? []
            : [
                {
                  organizacaoId: organizacao.id,
                  nome: organizacao.nome,
                  perfil: membro.perfil,
                  status: organizacao.status,
                },
              ];
        }),
    );
  }
  buscarPorId(organizacaoId: string, id: string): Promise<Membro | null> {
    return Promise.resolve(
      this.todos().find((membro) => membro.id === id && membro.organizacaoId === organizacaoId) ??
        null,
    );
  }
  buscarDoUsuario(organizacaoId: string, usuarioId: string): Promise<Membro | null> {
    return Promise.resolve(
      this.todos().find(
        (membro) => membro.usuarioId === usuarioId && membro.organizacaoId === organizacaoId,
      ) ?? null,
    );
  }
  async buscarAcesso(organizacaoId: string, usuarioId: string): Promise<AcessoMembro | null> {
    const membro = await this.buscarDoUsuario(organizacaoId, usuarioId);
    const organizacao = this.organizacoes.itens.get(organizacaoId);
    if (membro === null || organizacao === undefined) return null;
    return {
      perfil: membro.perfil,
      statusMembro: membro.status,
      statusOrganizacao: organizacao.status,
    };
  }
  listar(filtro: FiltroMembros): Promise<{ itens: Membro[]; total: number }> {
    const todos = this.todos().filter(
      (membro) =>
        membro.organizacaoId === filtro.organizacaoId &&
        (filtro.status === undefined || membro.status === filtro.status) &&
        (filtro.perfil === undefined || membro.perfil === filtro.perfil),
    );
    return Promise.resolve({
      itens: paginar(todos, filtro.pagina, filtro.tamanho),
      total: todos.length,
    });
  }
  listarAtivosComPerfis(organizacaoId: string, perfis: readonly PerfilMembro[]): Promise<Membro[]> {
    return Promise.resolve(
      this.todos().filter(
        (membro) =>
          membro.organizacaoId === organizacaoId &&
          membro.ehAtivo() &&
          perfis.includes(membro.perfil),
      ),
    );
  }
  salvar(membro: Membro): Promise<void> {
    return this.inserir(membro);
  }
  remover(membro: Membro): Promise<void> {
    this.itens.delete(membro.id);
    return Promise.resolve();
  }
}

export class ConvitesMemoria implements ConviteRepositorio {
  readonly itens = new Map<string, Convite>();
  private todos(): Convite[] {
    return [...this.itens.values()].map((convite) => Convite.reconstituir(convite.paraProps()));
  }
  inserir(convite: Convite): Promise<void> {
    this.itens.set(convite.id, Convite.reconstituir(convite.paraProps()));
    return Promise.resolve();
  }
  salvar(convite: Convite): Promise<void> {
    return this.inserir(convite);
  }
  buscarPorId(organizacaoId: string, id: string): Promise<Convite | null> {
    return Promise.resolve(
      this.todos().find(
        (convite) => convite.id === id && convite.organizacaoId === organizacaoId,
      ) ?? null,
    );
  }
  buscarPorTokenHash(tokenHash: string): Promise<Convite | null> {
    return Promise.resolve(
      this.todos().find((convite) => convite.paraProps().tokenHash === tokenHash) ?? null,
    );
  }
  listarPendentesDoEmail(organizacaoId: string, email: string): Promise<Convite[]> {
    return Promise.resolve(
      this.todos().filter(
        (convite) =>
          convite.organizacaoId === organizacaoId &&
          convite.email === email &&
          convite.paraProps().status === 'PENDENTE',
      ),
    );
  }
  contarPendentesVigentes(organizacaoId: string, agora: Date): Promise<number> {
    return Promise.resolve(
      this.todos().filter(
        (convite) => convite.organizacaoId === organizacaoId && convite.estaVigente(agora),
      ).length,
    );
  }
  listar(filtro: FiltroConvites): Promise<{ itens: Convite[]; total: number }> {
    const todos = this.todos()
      .filter(
        (convite) =>
          convite.organizacaoId === filtro.organizacaoId &&
          (filtro.situacao === undefined || convite.situacao(filtro.agora) === filtro.situacao),
      )
      .reverse();
    return Promise.resolve({
      itens: paginar(todos, filtro.pagina, filtro.tamanho),
      total: todos.length,
    });
  }
}

export class UsuariosEquipeFalsos implements UsuariosPorta {
  readonly porId = new Map<string, UsuarioDaEquipe>();
  adicionar(usuario: Partial<UsuarioDaEquipe> & { id: string }): UsuarioDaEquipe {
    const completo: UsuarioDaEquipe = {
      nome: `Pessoa ${usuario.id}`,
      email: `${usuario.id}@exemplo.com.br`,
      status: 'ATIVO',
      ...usuario,
    };
    this.porId.set(completo.id, completo);
    return completo;
  }
  buscarPorIds(ids: readonly string[]): Promise<UsuarioDaEquipe[]> {
    return Promise.resolve(ids.flatMap((id) => this.porId.get(id) ?? []));
  }
  buscarPorEmail(email: string): Promise<UsuarioDaEquipe | null> {
    return Promise.resolve(
      [...this.porId.values()].find((usuario) => usuario.email === email) ?? null,
    );
  }
}

export class SessoesEquipeFalsas implements SessoesPorta {
  readonly encerradas: string[] = [];
  encerrarTodasDoUsuario(usuarioId: string): Promise<void> {
    this.encerradas.push(usuarioId);
    return Promise.resolve();
  }
}

export class EmailsConviteFalsos implements EmailConvitePorta {
  readonly enviados: EmailConvite[] = [];
  enfileirar(email: EmailConvite): Promise<void> {
    this.enviados.push(email);
    return Promise.resolve();
  }
  /** Token do link do último e-mail. */
  ultimoToken(): string {
    const link = this.enviados.at(-1)?.link;
    if (link === undefined) throw new Error('nenhum e-mail de convite');
    const token = new URL(link).searchParams.get('token');
    if (token === null) throw new Error('link sem token');
    return token;
  }
}

/** Hub em memória: publicar entrega aos assinantes da organização. */
export class HubTempoRealFalso implements PublicadorTempoReal, AssinanteTempoReal {
  readonly publicados: { organizacaoId: string; evento: Omit<EventoTempoReal, 'id'> }[] = [];
  private readonly canal = new Subject<{ organizacaoId: string; evento: EventoTempoReal }>();
  assinantes = 0;
  private contador = 0;
  publicar(organizacaoId: string, evento: Omit<EventoTempoReal, 'id'>): Promise<void> {
    this.publicados.push({ organizacaoId, evento });
    this.contador += 1;
    this.canal.next({ organizacaoId, evento: { id: `evento-${this.contador}`, ...evento } });
    return Promise.resolve();
  }
  assinar(organizacaoId: string): Observable<EventoTempoReal> {
    return new Observable<EventoTempoReal>((assinante) => {
      this.assinantes += 1;
      const inscricao = this.canal
        .pipe(filter((mensagem) => mensagem.organizacaoId === organizacaoId))
        .subscribe((mensagem) => {
          assinante.next(mensagem.evento);
        });
      return () => {
        this.assinantes -= 1;
        inscricao.unsubscribe();
      };
    });
  }
  tipos(): string[] {
    return this.publicados.map((publicado) => publicado.evento.tipo);
  }
}

export const OPCOES_ORGANIZACOES_TESTE: OpcoesOrganizacoes = {
  appUrl: 'http://localhost:5180',
  conviteValidadeSegundos: 604800,
  conviteReenvioIntervaloSegundos: 60,
  convitesPendentesMaximo: 50,
};

export function criarFalsosOrganizacoes() {
  const organizacoes = new OrganizacoesMemoria();
  return {
    relogio: new RelogioFalso(),
    geradorId: new GeradorIdSequencial(),
    transacao: new TransacaoFalsa(),
    auditoria: new AuditoriaFalsa(),
    organizacoes,
    membros: new MembrosMemoria(organizacoes),
    convites: new ConvitesMemoria(),
    usuarios: new UsuariosEquipeFalsos(),
    sessoes: new SessoesEquipeFalsas(),
    emails: new EmailsConviteFalsos(),
    hub: new HubTempoRealFalso(),
    geradorToken: new GeradorTokenConviteNode(),
  };
}

export type FalsosOrganizacoes = ReturnType<typeof criarFalsosOrganizacoes>;

export interface KitOrganizacoes {
  modulo: TestingModule;
  falsos: FalsosOrganizacoes;
}

/** Casos de uso reais do módulo organizacoes sobre os falsos (injeção do Nest, sem HTTP). */
export async function criarKitOrganizacoes(
  opcoes: OpcoesOrganizacoes = OPCOES_ORGANIZACOES_TESTE,
): Promise<KitOrganizacoes> {
  const falsos = criarFalsosOrganizacoes();
  const providers: Provider[] = [
    ...CASOS_DE_USO_ORGANIZACOES,
    { provide: OPCOES_ORGANIZACOES, useValue: opcoes },
    { provide: RELOGIO, useValue: falsos.relogio },
    { provide: GERADOR_ID, useValue: falsos.geradorId },
    { provide: GERENCIADOR_TRANSACAO, useValue: falsos.transacao },
    { provide: REGISTRADOR_AUDITORIA, useValue: falsos.auditoria },
    { provide: ORGANIZACAO_REPOSITORIO, useValue: falsos.organizacoes },
    { provide: MEMBRO_REPOSITORIO, useValue: falsos.membros },
    { provide: CONVITE_REPOSITORIO, useValue: falsos.convites },
    { provide: USUARIOS_PORTA, useValue: falsos.usuarios },
    { provide: SESSOES_PORTA, useValue: falsos.sessoes },
    { provide: EMAIL_CONVITE, useValue: falsos.emails },
    { provide: GERADOR_TOKEN_CONVITE, useValue: falsos.geradorToken },
    { provide: PUBLICADOR_TEMPO_REAL, useValue: falsos.hub },
    { provide: ASSINANTE_TEMPO_REAL, useValue: falsos.hub },
  ];
  const modulo = await Test.createTestingModule({ providers }).compile();
  return { modulo, falsos };
}

/** Organização `ATIVA` gravada direto no repositório falso. */
export async function semearOrganizacao(
  falsos: FalsosOrganizacoes,
  dados: {
    id?: string;
    nome?: string;
    status?: 'ATIVA' | 'BLOQUEADA';
    documentoNumero?: string;
    emailContato?: string;
    criadoEm?: Date;
  } = {},
): Promise<Organizacao> {
  const bloqueada = dados.status === 'BLOQUEADA';
  const organizacao = Organizacao.reconstituir({
    id: dados.id ?? falsos.geradorId.gerar(),
    nome: dados.nome ?? 'Loja Exemplo',
    documentoTipo: 'CNPJ',
    documentoNumero: dados.documentoNumero ?? '11444777000161',
    emailContato: dados.emailContato ?? 'contato@exemplo.com.br',
    telefone: null,
    status: dados.status ?? 'ATIVA',
    bloqueadaEm: bloqueada ? AGORA_INICIAL : null,
    bloqueioMotivo: bloqueada ? 'Bloqueio de teste' : null,
    criadaPorUsuarioId: 'u-criador',
    criadoEm: dados.criadoEm ?? AGORA_INICIAL,
    atualizadoEm: AGORA_INICIAL,
  });
  await falsos.organizacoes.inserir(organizacao);
  return organizacao;
}

/** Usuário (no falso da identidade) e membro na organização. */
export async function semearMembro(
  falsos: FalsosOrganizacoes,
  organizacaoId: string,
  dados: {
    usuarioId?: string;
    perfil?: PerfilMembro;
    status?: 'ATIVO' | 'DESATIVADO';
    usuarioBloqueado?: boolean;
    email?: string;
  } = {},
): Promise<Membro> {
  const usuarioId = dados.usuarioId ?? falsos.geradorId.gerar();
  if (!falsos.usuarios.porId.has(usuarioId)) {
    falsos.usuarios.adicionar({
      id: usuarioId,
      status: dados.usuarioBloqueado === true ? 'BLOQUEADO' : 'ATIVO',
      ...(dados.email === undefined ? {} : { email: dados.email }),
    });
  }
  const membro = Membro.reconstituir({
    id: falsos.geradorId.gerar(),
    organizacaoId,
    usuarioId,
    perfil: dados.perfil ?? 'OPERADOR',
    status: dados.status ?? 'ATIVO',
    ultimoAcessoEm: null,
    criadoEm: falsos.relogio.agora(),
    atualizadoEm: falsos.relogio.agora(),
  });
  await falsos.membros.inserir(membro);
  falsos.relogio.avancar(1);
  return membro;
}
